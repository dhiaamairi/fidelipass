// Handler outbox campaign.batch (SPEC §7.3) : un lot de 100 cartes au plus.
// Variables du message ({prenom}, {solde}, {reste}…) remplies avec l'état de chaque carte.
// Relance et anniversaire au texte proposé : rédigés dans la langue de chaque client.
// Apple : message au dos de la carte (« Actualité ») + signal APNs. Google : message notifié si le
// quota de la carte le permet ; sinon la carte attend le lendemain (SPEC §7.4 : récompenses d'abord).
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { campaignDeliveries, campaigns, cards, customers, merchants, programs } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { customizedKinds, defaultAutomations } from "@/lib/automations/settings";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { unitsIn } from "@/lib/messaging/templates";
import { fillMessage, type MessageContext } from "@/lib/messaging/tokens";
import { sendCardEmails, type EmailSend } from "@/lib/notify/card-email";
import { sendCardNotifications, type WebPushSend } from "@/lib/notify/web-push";
import { reportError } from "@/lib/monitoring";
import { enqueueOutbox } from "@/lib/outbox/enqueue";
import { pushAppleUpdate } from "./apple-updates";
import { addMessage } from "./google";
import { createGoogleWalletHttp, googleWalletConfigured, type GoogleWalletHttp } from "./google-http";
import { releaseNotificationQuota, tryConsumeNotificationQuota } from "./quota";

const DAY_MS = 86_400_000;
// Carte en échec dans un lot : Google repasse 15 min plus tard (lot walletOnly) ; le signal Apple
// n'est pas rejoué, le message déjà rangé sur la carte partira avec le prochain signal.
const RETRY_FAILED_MS = 15 * 60_000;

type StoredCampaign = { kind: string; header: string; body: string };
type Target = MessageContext & { locale: string };

function messageFor(campaign: StoredCampaign, card: Target, proposed: boolean, merchantLocale: Locale): { header: string; body: string } {
  if (proposed && (campaign.kind === "winback" || campaign.kind === "birthday")) {
    const locale = isLocale(card.locale) ? card.locale : merchantLocale;
    const text = defaultAutomations(locale)[campaign.kind];
    return { header: fillMessage(text.header, card, unitsIn(locale)), body: fillMessage(text.body, card, unitsIn(locale)) };
  }
  const units = unitsIn(merchantLocale);
  return { header: fillMessage(campaign.header, card, units), body: fillMessage(campaign.body, card, units) };
}

// `walletOnly` : lot reporté au lendemain faute de quota Google ; la notification web et l'Apple
// sont déjà partis la veille, seule la carte Google reçoit le message.
export async function deliverCampaignBatch(
  merchantId: string,
  campaignId: string,
  cardIds: string[],
  http: GoogleWalletHttp = createGoogleWalletHttp(),
  options: { walletOnly?: boolean; send?: WebPushSend; sendEmail?: EmailSend } = {},
): Promise<{ sent: number; deferred: number }> {
  const prepared = await withMerchant(merchantId, async (tx) => {
    const [campaign] = await tx
      .select({ kind: campaigns.kind, header: campaigns.header, body: campaigns.body })
      .from(campaigns)
      .where(eq(campaigns.id, campaignId));
    if (!campaign) return null;
    const [merchant] = await tx.select({ automations: merchants.automations, locale: merchants.locale }).from(merchants);
    const merchantLocale = isLocale(merchant?.locale) ? merchant.locale : DEFAULT_LOCALE;
    const proposed = !customizedKinds(merchant?.automations).some((kind) => kind === campaign.kind);
    const targets = await tx
      .select({
        id: cards.id,
        balance: cards.balance,
        goal: cards.goal,
        googleObjectId: cards.googleObjectId,
        firstName: customers.firstName,
        merchant: merchants.name,
        reward: programs.rewardLabel,
        type: programs.type,
        locale: customers.locale,
      })
      .from(cards)
      .innerJoin(customers, eq(customers.id, cards.customerId))
      .innerJoin(programs, eq(programs.id, cards.programId))
      .innerJoin(merchants, eq(merchants.id, cards.merchantId))
      .where(and(inArray(cards.id, cardIds), eq(cards.status, "active")));
    for (const card of targets) {
      await tx
        .update(cards)
        .set({ lastMessage: messageFor(campaign, card, proposed, merchantLocale).body, updatedAt: sql`now()` })
        .where(eq(cards.id, card.id));
    }
    await tx
      .insert(campaignDeliveries)
      .values(targets.map((card) => ({ campaignId, cardId: card.id, merchantId })))
      .onConflictDoNothing();
    await tx.update(campaigns).set({ sentAt: sql`now()` }).where(and(eq(campaigns.id, campaignId), isNull(campaigns.sentAt)));
    return { campaign, targets, proposed, merchantLocale };
  });
  if (!prepared) return { sent: 0, deferred: 0 };

  const deferred: string[] = [];
  // Une carte en échec (Apple ou Google) ne bloque pas les autres : elle repasse seule plus tard,
  // et les notifications web et e-mails ci-dessous partent pour tout le lot.
  const failed: string[] = [];
  for (const card of prepared.targets) {
    try {
      if (!options.walletOnly) await pushAppleUpdate(merchantId, card.id);
      if (!googleWalletConfigured() || !card.googleObjectId) continue;
      const allowed = await withMerchant(merchantId, (tx) => tryConsumeNotificationQuota(tx, card.id));
      if (!allowed) {
        deferred.push(card.id);
        continue;
      }
      try {
        await addMessage(http, card.id, {
          id: `campaign-${campaignId}`, // rejouable : même identifiant pour la même campagne
          ...messageFor(prepared.campaign, card, prepared.proposed, prepared.merchantLocale),
          notify: true,
        });
      } catch (error) {
        await withMerchant(merchantId, (tx) => releaseNotificationQuota(tx, card.id));
        throw error;
      }
    } catch (error) {
      reportError(error, "campaign_card_failed", { merchantId });
      failed.push(card.id);
    }
  }
  if (deferred.length > 0) {
    await withMerchant(merchantId, (tx) =>
      enqueueOutbox(tx, "campaign.batch", { campaignId, cardIds: deferred, walletOnly: true }, { runAt: new Date(Date.now() + DAY_MS) }),
    );
  }
  if (failed.length > 0) {
    await withMerchant(merchantId, (tx) =>
      enqueueOutbox(tx, "campaign.batch", { campaignId, cardIds: failed, walletOnly: true }, { runAt: new Date(Date.now() + RETRY_FAILED_MS) }),
    );
  }
  // Notifications web et e-mails en dernier (jamais d'exception) : un nouvel essai du lot après un
  // échec Apple ou Google ne les renvoie pas.
  if (!options.walletOnly) {
    const items = prepared.targets.map((card) => ({
      cardId: card.id,
      notification: { ...messageFor(prepared.campaign, card, prepared.proposed, prepared.merchantLocale), tag: `campaign-${campaignId}` },
    }));
    await sendCardNotifications(merchantId, items, options.send);
    await sendCardEmails(merchantId, items, { send: options.sendEmail });
  }
  return { sent: prepared.targets.length - deferred.length, deferred: deferred.length };
}
