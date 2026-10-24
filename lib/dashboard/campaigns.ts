// Campagnes du patron (SPEC §6.4) : un message envoyé sur les cartes des clients d'un groupe, deux
// fois par semaine au plus. L'envoi passe par l'outbox (campaign.batch, lots de 100), inscrite dans
// la même transaction que la campagne ; rien de lent ici. Offre Pro.
import { sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import { auditLogs, campaignDeliveries, campaigns } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { enqueueOutbox } from "@/lib/outbox/enqueue";
import { audienceCondition, SEGMENTS, type Segment } from "./segments";

export const WEEKLY_CAMPAIGNS = 2; // dossier initial §17 : 2 campagnes par semaine et par commerce
const WEEK_SECONDS = 7 * 86_400;
const BATCH_SIZE = 100;
const RETURN_DAYS = 7; // un client « revenu » a eu un tampon dans les 7 jours suivant le message

export type CampaignInput = { segment: Segment; header: string; body: string };

async function weeklyUsage(tx: Tx): Promise<{ used: number; nextSlotAt: Date | null }> {
  const rows = await tx.execute<{ created_at: Date }>(sql`
    SELECT created_at FROM campaigns
    WHERE kind = 'broadcast' AND created_at > now() - interval '7 days'
    ORDER BY created_at ASC`);
  const oldest = rows[0]?.created_at;
  const used = rows.length;
  // Prochaine place libre : sept jours après la plus ancienne campagne de la fenêtre.
  return { used, nextSlotAt: used >= WEEKLY_CAMPAIGNS && oldest ? new Date(new Date(oldest).getTime() + WEEK_SECONDS * 1000) : null };
}

async function audienceCards(tx: Tx, segment: Segment): Promise<string[]> {
  const rows = await tx.execute<{ id: string }>(sql`
    SELECT c.id FROM cards c JOIN customers cu ON cu.id = c.customer_id
    WHERE ${audienceCondition(segment, { consentOnly: true })}
    ORDER BY c.created_at`);
  return rows.map((r) => r.id);
}

export async function campaignOverview(merchantId: string) {
  return withMerchant(merchantId, async (tx) => {
    const usage = await weeklyUsage(tx);
    // Taille de chaque groupe : clients joignables (accord donné), puis tous.
    const counts = await tx.execute<Record<string, number>>(sql`
      SELECT ${sql.join(
        SEGMENTS.map(
          (segment) => sql`count(*) FILTER (WHERE ${audienceCondition(segment, { consentOnly: true })})::int AS ${sql.identifier(segment)}`,
        ),
        sql`, `,
      )}
      FROM cards c JOIN customers cu ON cu.id = c.customer_id`);
    const history = await tx.execute<{
      id: string;
      kind: string;
      segment: string;
      header: string;
      body: string;
      created_at: Date;
      sent_at: Date | null;
      recipients: number | null;
      returned: number;
    }>(sql`
      SELECT ca.id, ca.kind, ca.segment, ca.header, ca.body, ca.created_at, ca.sent_at, ca.recipients,
        (SELECT count(DISTINCT d.card_id)::int FROM campaign_deliveries d
          WHERE d.campaign_id = ca.id AND EXISTS (
            SELECT 1 FROM transactions t
            WHERE t.card_id = d.card_id AND t.type = 'earn' AND t.method <> 'referral' AND t.voided_at IS NULL
              AND t.created_at > d.sent_at AND t.created_at <= d.sent_at + make_interval(days => ${RETURN_DAYS}))) AS returned
      FROM campaigns ca
      ORDER BY ca.created_at DESC
      LIMIT 30`);
    return {
      quota: { limit: WEEKLY_CAMPAIGNS, used: usage.used, nextSlotAt: usage.nextSlotAt?.toISOString() ?? null },
      audience: counts[0] ?? {},
      returnDays: RETURN_DAYS,
      campaigns: history.map((c) => ({
        id: c.id,
        kind: c.kind,
        segment: c.segment,
        header: c.header,
        body: c.body,
        createdAt: new Date(c.created_at).toISOString(),
        sentAt: c.sent_at ? new Date(c.sent_at).toISOString() : null,
        recipients: c.recipients ?? 0,
        returned: c.returned,
      })),
    };
  });
}

export async function sendCampaign(merchantId: string, userId: string, input: CampaignInput) {
  return withMerchant(merchantId, async (tx) => {
    // Deux envois simultanés ne doivent pas dépasser le quota : un verrou par commerce le temps
    // de la transaction.
    if (!planHas(await merchantPlanWithinTx(tx), "campaigns")) throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`campaigns:${merchantId}`}, 0))`);
    const usage = await weeklyUsage(tx);
    if (usage.used >= WEEKLY_CAMPAIGNS) {
      const retryAfter = usage.nextSlotAt ? Math.max(1, Math.ceil((usage.nextSlotAt.getTime() - Date.now()) / 1000)) : WEEK_SECONDS;
      throw new ApiError(409, "CAMPAIGN_QUOTA_REACHED", { retryAfter });
    }
    const cardIds = await audienceCards(tx, input.segment);
    if (cardIds.length === 0) throw new ApiError(409, "CAMPAIGN_NO_RECIPIENTS");

    const [campaign] = await tx
      .insert(campaigns)
      .values({ merchantId, kind: "broadcast", segment: input.segment, header: input.header, body: input.body, scheduledAt: sql`now()`, recipients: cardIds.length })
      .returning({ id: campaigns.id, createdAt: campaigns.createdAt });
    if (!campaign) throw new Error("campagne non créée");
    // Livraisons enregistrées tout de suite : jamais deux fois le même message à une carte.
    for (let i = 0; i < cardIds.length; i += 1000) {
      await tx
        .insert(campaignDeliveries)
        .values(cardIds.slice(i, i + 1000).map((cardId) => ({ campaignId: campaign.id, cardId, merchantId })))
        .onConflictDoNothing();
    }
    for (let i = 0; i < cardIds.length; i += BATCH_SIZE) {
      await enqueueOutbox(tx, "campaign.batch", { campaignId: campaign.id, cardIds: cardIds.slice(i, i + BATCH_SIZE) });
    }
    await tx.insert(auditLogs).values({
      merchantId,
      actor: `owner:${userId}`,
      action: "campaign.send",
      target: `campaign:${campaign.id}`,
      metadata: { segment: input.segment, recipients: cardIds.length },
    });
    return { id: campaign.id, recipients: cardIds.length, createdAt: campaign.createdAt };
  });
}
