// Handler outbox campaign.batch (SPEC §7.3) : un lot de 100 cartes au plus.
// Apple : message au dos de la carte (« Actualité ») + signal APNs. Google : message notifié si le
// quota de la carte le permet ; sinon la carte attend le lendemain (SPEC §7.4 : récompenses d'abord).
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { campaignDeliveries, campaigns, cards } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { enqueueOutbox } from "@/lib/outbox/enqueue";
import { pushAppleUpdate } from "./apple-updates";
import { addMessage } from "./google";
import { createGoogleWalletHttp, googleWalletConfigured, type GoogleWalletHttp } from "./google-http";
import { tryConsumeNotificationQuota } from "./quota";

const DAY_MS = 86_400_000;

function personalize(body: string, card: { balance: number; goal: number }): string {
  return body.replace("{balance}", String(card.balance)).replace("{goal}", String(card.goal));
}

export async function deliverCampaignBatch(
  merchantId: string,
  campaignId: string,
  cardIds: string[],
  http: GoogleWalletHttp = createGoogleWalletHttp(),
): Promise<{ sent: number; deferred: number }> {
  const prepared = await withMerchant(merchantId, async (tx) => {
    const [campaign] = await tx.select({ header: campaigns.header, body: campaigns.body }).from(campaigns).where(eq(campaigns.id, campaignId));
    if (!campaign) return null;
    const targets = await tx
      .select({ id: cards.id, balance: cards.balance, goal: cards.goal, googleObjectId: cards.googleObjectId })
      .from(cards)
      .where(and(inArray(cards.id, cardIds), eq(cards.status, "active")));
    for (const card of targets) {
      await tx
        .update(cards)
        .set({ lastMessage: personalize(campaign.body, card), updatedAt: sql`now()` })
        .where(eq(cards.id, card.id));
    }
    await tx
      .insert(campaignDeliveries)
      .values(targets.map((card) => ({ campaignId, cardId: card.id, merchantId })))
      .onConflictDoNothing();
    await tx.update(campaigns).set({ sentAt: sql`now()` }).where(and(eq(campaigns.id, campaignId), isNull(campaigns.sentAt)));
    return { campaign, targets };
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
      header: prepared.campaign.header,
      body: personalize(prepared.campaign.body, card),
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
