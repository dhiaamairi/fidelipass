// Relance des absents (SPEC §11) : clients consentants absents depuis 30 jours (ou le délai choisi
// par le patron : 45, 60, 90), une seule fois par période d'absence (une nouvelle visite les rend de
// nouveau éligibles plus tard). Coupée par le patron ou hors offre Pro : rien n'est envoyé.
import { sql } from "drizzle-orm";
import { activeAutomationWithinTx } from "@/lib/automations/store";
import { campaignsAllowed } from "@/lib/billing/subscription";
import { campaignDeliveries, campaigns, merchants } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { fillMessage } from "@/lib/messaging/tokens";
import { enqueueOutbox } from "@/lib/outbox/enqueue";

const BATCH_SIZE = 100; // SPEC §7.3 : campaign.batch par lots de 100 cartes
const MAX_PER_RUN = 2000;

export async function runWinbackForMerchant(merchantId: string): Promise<{ campaignId: string | null; cards: number }> {
  // Abonnement suspendu ou résilié : pas de campagne, même automatique (CLAUDE.md règle 8).
  if (!(await campaignsAllowed(merchantId))) return { campaignId: null, cards: 0 };
  return withMerchant(merchantId, async (tx) => {
    const settings = await activeAutomationWithinTx(tx, "winback");
    if (!settings) return { campaignId: null, cards: 0 };
    // Une livraison de relance postérieure à la dernière visite = déjà relancé pour cette absence.
    const eligible = await tx.execute<{ card_id: string }>(sql`
      SELECT c.id AS card_id
      FROM cards c
      JOIN customers cu ON cu.id = c.customer_id
      WHERE c.status = 'active'
        AND cu.deleted_at IS NULL
        AND cu.consent_marketing_at IS NOT NULL
        AND cu.last_visit_at < now() - make_interval(days => ${settings.days})
        AND NOT EXISTS (
          SELECT 1 FROM campaign_deliveries d
          JOIN campaigns ca ON ca.id = d.campaign_id AND ca.kind = 'winback'
          WHERE d.card_id = c.id AND d.sent_at > cu.last_visit_at
        )
      ORDER BY cu.last_visit_at
      LIMIT ${MAX_PER_RUN}`);
    if (eligible.length === 0) return { campaignId: null, cards: 0 };

    // Texte enregistré dans la langue du commerce (historique) ; un texte proposé est envoyé à
    // chaque client dans sa langue (lib/wallet/campaigns.ts).
    const [merchant] = await tx.select({ name: merchants.name }).from(merchants);
    const [campaign] = await tx
      .insert(campaigns)
      .values({
        merchantId,
        kind: "winback",
        segment: `absents_${settings.days}j`,
        header: fillMessage(settings.header, { merchant: merchant?.name ?? "" }),
        // {solde}, {prenom}… sont remplis carte par carte au moment de l'envoi.
        body: fillMessage(settings.body, { merchant: merchant?.name ?? "" }),
        scheduledAt: sql`now()`,
        recipients: eligible.length,
      })
      .returning({ id: campaigns.id });
    if (!campaign) throw new Error("campagne non créée");

    // Livraison enregistrée dès maintenant : la tâche du lendemain ne relancera pas les mêmes cartes,
    // même si l'outbox n'a pas encore envoyé (« jamais deux fois le même message »).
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
