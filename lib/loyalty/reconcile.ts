// Contrôle des soldes (db/schema.sql §5) : cards.balance doit égaler la somme des transactions
// non annulées, gift_cards.balance_cents la somme de leur journal. Un écart est signalé, jamais corrigé automatiquement (SPEC §11).
import { sql } from "drizzle-orm";
import { withMerchant } from "@/lib/db/tenant";

export type BalanceDiscrepancy = { cardId: string; balance: number; computed: number };

export async function findBalanceDiscrepancies(merchantId: string): Promise<BalanceDiscrepancy[]> {
  return withMerchant(merchantId, async (tx) => {
    const rows = await tx.execute<{ card_id: string; balance: number; computed: number }>(sql`
      SELECT c.id AS card_id, c.balance, COALESCE(SUM(t.delta), 0)::int AS computed
      FROM cards c
      LEFT JOIN transactions t ON t.card_id = c.id AND t.voided_at IS NULL
      GROUP BY c.id
      HAVING c.balance <> COALESCE(SUM(t.delta), 0)`);
    return rows.map((r) => ({ cardId: r.card_id, balance: r.balance, computed: r.computed }));
  });
}

// Cartes cadeaux : balance_cents doit égaler la somme de leur journal (annulations comprises).
export type GiftCardDiscrepancy = { giftCardId: string; balanceCents: number; computedCents: number };

export async function findGiftCardDiscrepancies(merchantId: string): Promise<GiftCardDiscrepancy[]> {
  return withMerchant(merchantId, async (tx) => {
    const rows = await tx.execute<{ gift_card_id: string; balance_cents: number; computed: number }>(sql`
      SELECT g.id AS gift_card_id, g.balance_cents, COALESCE(SUM(o.delta_cents), 0)::int AS computed
      FROM gift_cards g
      LEFT JOIN gift_card_operations o ON o.gift_card_id = g.id
      GROUP BY g.id
      HAVING g.balance_cents <> COALESCE(SUM(o.delta_cents), 0)`);
    return rows.map((r) => ({ giftCardId: r.gift_card_id, balanceCents: r.balance_cents, computedCents: r.computed }));
  });
}
