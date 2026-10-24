// Message d'anniversaire (dossier initial §17) : le jour J, 9 h à Paris, aux clients consentants
// qui ont donné leur anniversaire. Une fois par an au plus ; le 29 février est fêté le 28 les
// années non bissextiles. Bloqué si l'abonnement est suspendu (CLAUDE.md règle 8 : campagnes),
// si le patron l'a coupé ou si son offre ne comprend pas les automatisations (offre Pro).
import { sql } from "drizzle-orm";
import { activeAutomationWithinTx } from "@/lib/automations/store";
import { campaignsAllowed } from "@/lib/billing/subscription";
import { campaignDeliveries, campaigns, merchants } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { fillMessage } from "@/lib/messaging/tokens";
import { enqueueOutbox } from "@/lib/outbox/enqueue";

const BATCH_SIZE = 100;

// Jour et mois du jour à Paris (fuseau des tâches planifiées).
export function parisToday(now = new Date()): { month: number; day: number; leapYear: boolean } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const year = get("year");
  return { month: get("month"), day: get("day"), leapYear: (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 };
}

export async function runBirthdayForMerchant(merchantId: string, today = parisToday()): Promise<{ campaignId: string | null; cards: number }> {
  if (!(await campaignsAllowed(merchantId))) return { campaignId: null, cards: 0 };
  // 28 février d'une année non bissextile : on fête aussi les clients nés un 29 février.
  const days = today.month === 2 && today.day === 28 && !today.leapYear ? [28, 29] : [today.day];
  return withMerchant(merchantId, async (tx) => {
    const settings = await activeAutomationWithinTx(tx, "birthday");
    if (!settings) return { campaignId: null, cards: 0 };
    const eligible = await tx.execute<{ card_id: string }>(sql`
      SELECT c.id AS card_id
      FROM cards c
      JOIN customers cu ON cu.id = c.customer_id
      WHERE c.status = 'active'
        AND cu.deleted_at IS NULL
        AND cu.consent_marketing_at IS NOT NULL
        AND cu.birthday IS NOT NULL
        AND extract(month FROM cu.birthday) = ${today.month}
        AND extract(day FROM cu.birthday) IN (${sql.join(days.map((d) => sql`${d}`), sql`, `)})
        AND NOT EXISTS (
          SELECT 1 FROM campaign_deliveries d
          JOIN campaigns ca ON ca.id = d.campaign_id AND ca.kind = 'birthday'
          WHERE d.card_id = c.id AND d.sent_at > now() - interval '300 days'
        )`);
    if (eligible.length === 0) return { campaignId: null, cards: 0 };

    const [merchant] = await tx.select({ name: merchants.name }).from(merchants);
    const [campaign] = await tx
      .insert(campaigns)
      .values({
        merchantId,
        kind: "birthday",
        segment: "birthday",
        // Le commerce est rempli tout de suite ; prénom, solde… carte par carte à l'envoi.
        header: fillMessage(settings.header, { merchant: merchant?.name ?? "" }),
        body: fillMessage(settings.body, { merchant: merchant?.name ?? "" }),
        scheduledAt: sql`now()`,
        recipients: eligible.length,
      })
      .returning({ id: campaigns.id });
    if (!campaign) throw new Error("campagne non créée");
    const cardIds = eligible.map((row) => row.card_id);
    await tx
      .insert(campaignDeliveries)
      .values(cardIds.map((cardId) => ({ campaignId: campaign.id, cardId, merchantId })))
      .onConflictDoNothing();
    for (let i = 0; i < cardIds.length; i += BATCH_SIZE) {
      await enqueueOutbox(tx, "campaign.batch", { campaignId: campaign.id, cardIds: cardIds.slice(i, i + BATCH_SIZE) });
    }
    return { campaignId: campaign.id, cards: cardIds.length };
  });
}
