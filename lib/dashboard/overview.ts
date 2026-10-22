// Indicateurs de l'accueil du tableau de bord (et du rapport du lundi, étape 9).
// Visite = tampon/points non annulé, hors tampon de bienvenue et bonus de parrainage.
import { sql } from "drizzle-orm";
import { withMerchant } from "@/lib/db/tenant";

export type Overview = {
  period: { from: string; to: string };
  customers: { total: number; new: number };
  visits: number;
  rewards: number;
  // Clients venus au moins 2 jours différents / clients venus au moins une fois, sur 30 jours.
  returnRate30d: number | null;
  // Montants saisis au comptoir (euros) ; panier moyen null tant qu'aucun montant n'est saisi.
  revenue: { total: number; visitsWithAmount: number; averageBasket: number | null };
};

export async function getOverview(merchantId: string, period: { from: Date; to: Date }): Promise<Overview> {
  const from = period.from.toISOString();
  const to = period.to.toISOString();
  return withMerchant(merchantId, async (tx) => {
    const [counts] = await tx.execute<{ total: number; fresh: number; visits: number; rewards: number; revenue: number; with_amount: number }>(sql`
      SELECT
        (SELECT count(*) FROM customers WHERE deleted_at IS NULL)::int AS total,
        (SELECT count(*) FROM customers
          WHERE deleted_at IS NULL AND created_at >= ${from}::timestamptz AND created_at < ${to}::timestamptz)::int AS fresh,
        (SELECT count(*) FROM transactions
          WHERE type = 'earn' AND method NOT IN ('enroll', 'referral') AND voided_at IS NULL
            AND created_at >= ${from}::timestamptz AND created_at < ${to}::timestamptz)::int AS visits,
        (SELECT count(*) FROM transactions
          WHERE type = 'redeem' AND voided_at IS NULL
            AND created_at >= ${from}::timestamptz AND created_at < ${to}::timestamptz)::int AS rewards,
        -- Chiffre d'affaires : montants saisis au comptoir (obligatoires en points, facultatifs en tampons).
        (SELECT COALESCE(sum(amount), 0) FROM transactions
          WHERE type = 'earn' AND method NOT IN ('enroll', 'referral') AND voided_at IS NULL AND amount IS NOT NULL
            AND created_at >= ${from}::timestamptz AND created_at < ${to}::timestamptz)::float AS revenue,
        (SELECT count(*) FROM transactions
          WHERE type = 'earn' AND method NOT IN ('enroll', 'referral') AND voided_at IS NULL AND amount IS NOT NULL
            AND created_at >= ${from}::timestamptz AND created_at < ${to}::timestamptz)::int AS with_amount`);
    const [rate] = await tx.execute<{ rate: number | null }>(sql`
      SELECT (COUNT(*) FILTER (WHERE days >= 2))::float / NULLIF(COUNT(*), 0) AS rate
      FROM (
        SELECT t.card_id, COUNT(DISTINCT date_trunc('day', t.created_at AT TIME ZONE m.timezone)) AS days
        FROM transactions t JOIN merchants m ON m.id = t.merchant_id
        WHERE t.type = 'earn' AND t.method <> 'referral' AND t.voided_at IS NULL
          AND t.created_at >= ${to}::timestamptz - interval '30 days' AND t.created_at < ${to}::timestamptz
        GROUP BY t.card_id
      ) v`);
    return {
      period: { from, to },
      customers: { total: counts?.total ?? 0, new: counts?.fresh ?? 0 },
      visits: counts?.visits ?? 0,
      rewards: counts?.rewards ?? 0,
      returnRate30d: rate?.rate === null || rate?.rate === undefined ? null : Math.round(rate.rate * 1000) / 1000,
      // Passages avec montant seulement ; panier moyen null tant qu'aucun montant n'est saisi.
      revenue: {
        total: Math.round((counts?.revenue ?? 0) * 100) / 100,
        visitsWithAmount: counts?.with_amount ?? 0,
        averageBasket: counts?.with_amount ? Math.round(((counts.revenue ?? 0) / counts.with_amount) * 100) / 100 : null,
      },
    };
  });
}
