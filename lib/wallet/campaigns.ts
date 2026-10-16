// Handler outbox campaign.batch (SPEC §7.3) : un lot de 100 cartes au plus.
// Apple : message au dos de la carte (« Actualité ») + signal APNs. Google : message notifié si le
// quota de la carte le permet ; sinon la carte attend le lendemain (SPEC §7.4 : récompenses d'abord).
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { campaignDeliveries, campaigns, cards, customers, merchants } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { renderMessage } from "@/lib/messaging/templates";
import { enqueueOutbox } from "@/lib/outbox/enqueue";
import { pushAppleUpdate } from "./apple-updates";
import { addMessage } from "./google";
import { createGoogleWalletHttp, googleWalletConfigured, type GoogleWalletHttp } from "./google-http";
import { tryConsumeNotificationQuota } from "./quota";

const DAY_MS = 86_400_000;

type Target = { id: string; balance: number; goal: number; googleObjectId: string | null; locale: string };
type StoredCampaign = { kind: string; header: string; body: string };

function personalize(body: string, card: { balance: number; goal: number }): string {
  return body.replace("{balance}", String(card.balance)).replace("{goal}", String(card.goal));
}

// Relance automatique : texte rédigé dans la langue de chaque client. Campagne du patron : son texte.
function messageFor(campaign: StoredCampaign, card: Target, merchantName: string): { header: string; body: string } {
  if (campaign.kind !== "winback") return { header: campaign.header, body: personalize(campaign.body, card) };
  const locale = isLocale(card.locale) ? card.locale : DEFAULT_LOCALE;
  const vars = { merchant: merchantName, balance: String(card.balance), goal: String(card.goal) };
  return { header: renderMessage("winbackHeader", vars, locale), body: renderMessage("winbackBody", vars, locale) };
}

export async function deliverCampaignBatch(
  merchantId: string,
  campaignId: string,
  cardIds: string[],
  http: GoogleWalletHttp = createGoogleWalletHttp(),
): Promise<{ sent: number; deferred: number }> {
  const prepared = await withMerchant(merchantId, async (tx) => {
    const [campaign] = await tx
      .select({ kind: campaigns.kind, header: campaigns.header, body: campaigns.body })
      .from(campaigns)
      .where(eq(campaigns.id, campaignId));
    if (!campaign) return null;
    const [merchant] = await tx.select({ name: merchants.name }).from(merchants);
    const merchantName = merchant?.name ?? "";
    const targets: Target[] = await tx
      .select({ id: cards.id, balance: cards.balance, goal: cards.goal, googleObjectId: cards.googleObjectId, locale: customers.locale })
      .from(cards)
      .innerJoin(customers, eq(customers.id, cards.customerId))
      .where(and(inArray(cards.id, cardIds), eq(cards.status, "active")));
    for (const card of targets) {
      await tx
        .update(cards)
        .set({ lastMessage: messageFor(campaign, card, merchantName).body, updatedAt: sql`now()` })
        .where(eq(cards.id, card.id));
    }
    await tx
      .insert(campaignDeliveries)
      .values(targets.map((card) => ({ campaignId, cardId: card.id, merchantId })))
      .onConflictDoNothing();
    await tx.update(campaigns).set({ sentAt: sql`now()` }).where(and(eq(campaigns.id, campaignId), isNull(campaigns.sentAt)));
    return { campaign, targets, merchantName };
  });
  if (!prepared) return { sent: 0, deferred: 0 };

  const deferred: string[] = [];
  for (const card of prepared.targets) {
    await pushAppleUpdate(merchantId, card.id);
    if (!googleWalletConfigured() || !card.googleObjectId) continue;
    const allowed = await withMerchant(merchantId, (tx) => tryConsumeNotificationQuota(tx, card.id));
    if (!allowed) {
      deferred.push(card.id);
      continue;
    }
    await addMessage(http, card.id, {
      id: `campaign-${campaignId}`, // rejouable : même identifiant pour la même campagne
      ...messageFor(prepared.campaign, card, prepared.merchantName),
      notify: true,
    });
  }
  if (deferred.length > 0) {
    await withMerchant(merchantId, (tx) =>
      enqueueOutbox(tx, "campaign.batch", { campaignId, cardIds: deferred }, { runAt: new Date(Date.now() + DAY_MS) }),
    );
  }
  return { sent: prepared.targets.length - deferred.length, deferred: deferred.length };
}
