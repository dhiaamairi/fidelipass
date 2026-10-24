// Tâches d'entretien (SPEC §11) : contrôle des soldes, anonymisation des clients inactifs.
import { sql } from "drizzle-orm";
import { withMerchant } from "@/lib/db/tenant";
import { logError } from "@/lib/log";
import { findBalanceDiscrepancies, findGiftCardDiscrepancies } from "@/lib/loyalty/reconcile";
import { reportMessage } from "@/lib/monitoring";
import { eraseCustomer } from "@/lib/privacy/erase";

// Écart de solde → Sentry ; JAMAIS de correction automatique (un humain doit comprendre la cause).
export async function reconcileMerchant(merchantId: string): Promise<number> {
  const discrepancies = await findBalanceDiscrepancies(merchantId);
  for (const d of discrepancies) {
    logError("balance_discrepancy", "solde différent de la somme des transactions", { merchantId, cardId: d.cardId });
    reportMessage("Écart de solde détecté", { event: "balance_discrepancy", merchantId, cardId: d.cardId }, {
      balance: d.balance,
      computed: d.computed,
    });
  }
  const gifts = await findGiftCardDiscrepancies(merchantId);
  for (const d of gifts) {
    logError("balance_discrepancy", "solde de carte cadeau différent de la somme de son journal", { merchantId, giftCardId: d.giftCardId });
    reportMessage("Écart de solde détecté", { event: "balance_discrepancy", merchantId, giftCardId: d.giftCardId }, {
      balance: d.balanceCents,
      computed: d.computedCents,
    });
  }
  return discrepancies.length + gifts.length;
}

export const INACTIVITY_YEARS = 3;
const ERASE_BATCH = 500;

// Clients sans visite depuis 3 ans (ou inscrits il y a 3 ans sans jamais revenir) : anonymisés.
export async function anonymizeInactiveCustomers(merchantId: string): Promise<number> {
  const ids = await withMerchant(merchantId, async (tx) => {
    const rows = await tx.execute<{ id: string }>(sql`
      SELECT id FROM customers
      WHERE deleted_at IS NULL
        AND COALESCE(last_visit_at, created_at) < now() - make_interval(years => ${INACTIVITY_YEARS})
      LIMIT ${ERASE_BATCH}`);
    return rows.map((r) => r.id);
  });
  for (const id of ids) await eraseCustomer(merchantId, id, "system");
  return ids.length;
}
