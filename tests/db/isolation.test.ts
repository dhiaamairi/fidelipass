// SPEC §13 test 1 : isolation entre commerçants, avec le rôle applicatif fidelipass_app.
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { applyAppRole } from "@/lib/db/app-role";
import { appDb, requireEnv } from "@/lib/db/client";
import { cards, customers, giftCardOperations, giftCards, outboxEvents, transactions } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { createMerchantFixture, superDb, superSql, setupTestDatabase, type MerchantFixture } from "../helpers/db";
import { catchPgError, PG } from "../helpers/pg-error";

setupTestDatabase();

// Tables que la fixture remplit pour chaque commerce, avec leur colonne de rattachement.
const TABLES: [table: string, column: string][] = [
  ["merchants", "id"],
  ["stores", "merchant_id"],
  ["staff", "merchant_id"],
  ["devices", "merchant_id"],
  ["programs", "merchant_id"],
  ["customers", "merchant_id"],
  ["cards", "merchant_id"],
  ["transactions", "merchant_id"],
  ["outbox_events", "merchant_id"],
  ["audit_logs", "merchant_id"],
  ["subscriptions", "merchant_id"],
  ["media", "merchant_id"],
  ["push_subscriptions", "merchant_id"],
  ["gift_cards", "merchant_id"],
  ["gift_card_operations", "merchant_id"],
];
// Tables d'un commerce que la fixture ne remplit pas : leur RLS est tout de même vérifiée.
const UNSEEDED = new Set([
  "staff_sessions",
  "rewards",
  "checkin_requests",
  "wallet_registrations",
  "notification_quota",
  "campaigns",
  "campaign_deliveries",
  "otp_codes",
  "pairing_codes",
  "feature_flags",
  // Offres limitées : l'utilisation d'une offre d'un autre commerce est testée dans
  // tests/api/offers-reviews.test.ts (OFFER_NOT_AVAILABLE).
  "offers",
  "offer_uses",
]);

async function countRows(tx: Tx, table: string, column: string, merchantId?: string): Promise<number> {
  const where = merchantId ? sql` WHERE ${sql.identifier(column)} = ${merchantId}` : sql``;
  const rows = await tx.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM ${sql.identifier(table)}${where}`);
  return rows[0]?.n ?? -1;
}

let a: MerchantFixture;
let b: MerchantFixture;

beforeEach(async () => {
  a = await createMerchantFixture("a");
  b = await createMerchantFixture("b");
});

describe("rôle applicatif", () => {
  it("les tests s'exécutent avec fidelipass_app, ni superutilisateur ni BYPASSRLS", async () => {
    const rows = await appDb().execute<{ usr: string; rolsuper: boolean; rolbypassrls: boolean }>(
      sql`SELECT current_user AS usr, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
    );
    expect(rows[0]).toEqual({ usr: "fidelipass_app", rolsuper: false, rolbypassrls: false });
  });

  it("Supabase : db:app-role retire tous les droits de la clé publique (anon, authenticated)", async () => {
    const granted = async () => {
      const [row] = await superSql<{ n: number }[]>`
        SELECT count(*)::int AS n FROM pg_tables t CROSS JOIN unnest(ARRAY['anon', 'authenticated']) AS r(name)
        WHERE t.schemaname = 'public'
          AND has_table_privilege(r.name, format('public.%I', t.tablename), 'SELECT, INSERT, UPDATE, DELETE')`;
      return row?.n;
    };
    for (const role of ["anon", "authenticated"]) {
      await superSql.unsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN CREATE ROLE ${role} NOLOGIN; END IF; END $$`);
      await superSql.unsafe(`GRANT ALL ON ALL TABLES IN SCHEMA public TO ${role}`); // droits par défaut chez Supabase
    }
    try {
      expect(await granted()).toBeGreaterThan(0);
      await applyAppRole(requireEnv("DATABASE_URL_ADMIN"), decodeURIComponent(new URL(requireEnv("DATABASE_URL")).password));
      expect(await granted()).toBe(0);
    } finally {
      for (const role of ["anon", "authenticated"]) {
        await superSql.unsafe(`DROP OWNED BY ${role}`);
        await superSql.unsafe(`DROP ROLE ${role}`);
      }
    }
  });
});

describe("RLS sur toutes les tables d'un commerce (CLAUDE.md règle 4)", () => {
  it("chaque table portant un merchant_id a la RLS activée, forcée et la politique tenant_isolation", async () => {
    const rows = await superDb.execute<{ table: string; enabled: boolean; forced: boolean; policies: number }>(sql`
      SELECT c.relname AS table, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced,
             (SELECT count(*)::int FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname AND p.policyname = 'tenant_isolation') AS policies
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
      WHERE c.relkind = 'r'
        AND (c.relname = 'merchants' OR EXISTS (
          SELECT 1 FROM information_schema.columns col
          WHERE col.table_schema = 'public' AND col.table_name = c.relname AND col.column_name = 'merchant_id'))
      ORDER BY c.relname`);
    expect(rows.length).toBeGreaterThanOrEqual(TABLES.length);
    expect(rows.filter((r) => !r.enabled || !r.forced || r.policies !== 1).map((r) => r.table)).toEqual([]);
    // Toute table du commerce figure aussi dans les tests de lecture ci-dessous… ou s'y ajoute.
    const tested = new Set(TABLES.map(([table]) => table));
    expect(rows.map((r) => r.table).filter((table) => !tested.has(table) && !UNSEEDED.has(table))).toEqual([]);
  });
});

describe("lecture", () => {
  it.each(TABLES)("dans withMerchant(A), %s ne contient que les lignes de A", async (table, column) => {
    await withMerchant(a.merchantId, async (tx) => {
      expect(await countRows(tx, table, column, b.merchantId)).toBe(0);
      const visible = await countRows(tx, table, column);
      expect(visible).toBeGreaterThan(0);
      expect(visible).toBe(await countRows(tx, table, column, a.merchantId));
    });
  });

  it.each(TABLES)("sans contexte, %s est vide", async (table) => {
    const rows = await appDb().execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM ${sql.identifier(table)}`);
    expect(rows[0]?.n).toBe(0);
  });

  it("le contexte d'une transaction ne fuit pas vers les requêtes suivantes du pool", async () => {
    for (let i = 0; i < 10; i++) {
      await withMerchant(a.merchantId, async (tx) => {
        expect(await countRows(tx, "cards", "merchant_id")).toBe(1);
      });
      const rows = await appDb().select({ id: cards.id }).from(cards);
      expect(rows).toEqual([]);
    }
  });
});

describe("écriture", () => {
  it("dans withMerchant(A), modifier ou supprimer les données de B ne touche aucune ligne", async () => {
    await withMerchant(a.merchantId, async (tx) => {
      const updatedCards = await tx.update(cards).set({ balance: 99 }).where(eq(cards.merchantId, b.merchantId)).returning();
      const updatedCustomers = await tx
        .update(customers)
        .set({ firstName: "Piraté" })
        .where(eq(customers.merchantId, b.merchantId))
        .returning();
      const voided = await tx
        .update(transactions)
        .set({ voidedAt: new Date() })
        .where(eq(transactions.merchantId, b.merchantId))
        .returning({ id: transactions.id });
      const deleted = await tx.delete(customers).where(eq(customers.merchantId, b.merchantId)).returning();
      expect([updatedCards.length, updatedCustomers.length, voided.length, deleted.length]).toEqual([0, 0, 0, 0]);
    });
    const [cardB] = await superDb.select().from(cards).where(eq(cards.id, b.cardId));
    const [customerB] = await superDb.select().from(customers).where(eq(customers.id, b.customerId));
    const [txB] = await superDb.select().from(transactions).where(eq(transactions.id, b.transactionId));
    expect(cardB?.balance).toBe(1);
    expect(customerB?.firstName).toBe("Client");
    expect(txB?.voidedAt).toBeNull();
  });

  it("dans withMerchant(A), insérer une ligne pour B est refusé par la RLS", async () => {
    const code = await catchPgError(() =>
      withMerchant(a.merchantId, (tx) =>
        tx.insert(outboxEvents).values({ merchantId: b.merchantId, kind: "wallet.update", payload: {} }),
      ),
    );
    expect(code).toBe(PG.insufficientPrivilege);
  });

  it("dans withMerchant(A), insérer une ligne pour A est accepté", async () => {
    await withMerchant(a.merchantId, (tx) =>
      tx.insert(outboxEvents).values({ merchantId: a.merchantId, kind: "wallet.update", payload: {} }),
    );
    const rows = await superDb.select().from(outboxEvents).where(eq(outboxEvents.merchantId, a.merchantId));
    expect(rows).toHaveLength(2);
  });

  it("sans contexte, aucune insertion n'est possible", async () => {
    const code = await catchPgError(() =>
      appDb().insert(outboxEvents).values({ merchantId: a.merchantId, kind: "wallet.update", payload: {} }),
    );
    expect(code).toBe(PG.insufficientPrivilege);
  });
});

describe("journal immuable (CLAUDE.md règle 2)", () => {
  it("DELETE sur transactions est refusé au rôle applicatif", async () => {
    const code = await catchPgError(() =>
      withMerchant(a.merchantId, (tx) => tx.delete(transactions).where(eq(transactions.id, a.transactionId))),
    );
    expect(code).toBe(PG.insufficientPrivilege);
  });

  it("UPDATE d'une autre colonne que voided_at/voided_by est refusé", async () => {
    const code = await catchPgError(() =>
      withMerchant(a.merchantId, (tx) =>
        tx.update(transactions).set({ delta: 5 }).where(eq(transactions.id, a.transactionId)),
      ),
    );
    expect(code).toBe(PG.insufficientPrivilege);
  });

  it("le journal des cartes cadeaux ne se modifie ni ne se supprime ; la carte, elle, se met à jour", async () => {
    const deleted = await catchPgError(() =>
      withMerchant(a.merchantId, (tx) => tx.delete(giftCardOperations).where(eq(giftCardOperations.id, a.giftOperationId))),
    );
    const updated = await catchPgError(() =>
      withMerchant(a.merchantId, (tx) => tx.update(giftCardOperations).set({ deltaCents: 1 }).where(eq(giftCardOperations.id, a.giftOperationId))),
    );
    expect([deleted, updated]).toEqual([PG.insufficientPrivilege, PG.insufficientPrivilege]);
    const rows = await withMerchant(a.merchantId, (tx) =>
      tx.update(giftCards).set({ status: "canceled" }).where(eq(giftCards.id, a.giftCardId)).returning({ id: giftCards.id }),
    );
    expect(rows).toHaveLength(1);
    // Carte cadeau de B : invisible, donc rien n'est modifié.
    const foreign = await withMerchant(a.merchantId, (tx) =>
      tx.update(giftCards).set({ status: "canceled" }).where(eq(giftCards.id, b.giftCardId)).returning({ id: giftCards.id }),
    );
    expect(foreign).toEqual([]);
  });

  it("UPDATE de voided_at et voided_by est accepté", async () => {
    const rows = await withMerchant(a.merchantId, (tx) =>
      tx
        .update(transactions)
        .set({ voidedAt: new Date(), voidedBy: a.staffId })
        .where(eq(transactions.id, a.transactionId))
        .returning({ id: transactions.id }),
    );
    expect(rows).toHaveLength(1);
  });
});

describe("withMerchant", () => {
  it("refuse un identifiant de commerce invalide", async () => {
    await expect(withMerchant("pas-un-uuid", async () => 1)).rejects.toThrow("merchantId invalide");
  });

  it("un commerce inconnu ne voit rien", async () => {
    await withMerchant(randomUUID(), async (tx) => {
      expect(await countRows(tx, "cards", "merchant_id")).toBe(0);
    });
  });
});
