// Service de transaction : SPEC §13 tests 2 à 10, décisions 1A et 2A, adjust, contrôle des soldes.
import { and, eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { ApiError, type ErrorCode } from "@/lib/api/errors";
import { auditLogs, cards, customers, outboxEvents, programs, transactions } from "@/lib/db/schema";
import { findBalanceDiscrepancies } from "@/lib/loyalty/reconcile";
import { adjust, earn, earnWithinTx, redeem, redeemWithinTx, voidTransaction } from "@/lib/loyalty/transactions";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { superDb, superSql, setupTestDatabase } from "../helpers/db";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

setupTestDatabase();

async function expectApiError(promise: Promise<unknown>, code: ErrorCode): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).code).toBe(code);
  return error as ApiError;
}

const scan = (f: LoyaltyFixture, actor = f.actor()) => earn(actor, { cardToken: f.cardToken, method: "scan" });

async function cardRow(f: LoyaltyFixture) {
  const [row] = await superDb.select().from(cards).where(eq(cards.id, f.cardId));
  if (!row) throw new Error("carte absente");
  return row;
}

async function outboxReasons(f: LoyaltyFixture): Promise<string[]> {
  const rows = await superDb.select().from(outboxEvents).where(eq(outboxEvents.merchantId, f.merchantId));
  return rows.map((r) => (r.payload as { reason: string }).reason);
}

const ago = (minutes: number) => sql`now() - make_interval(mins => ${minutes})`;

describe("earn", () => {
  it("test 2 : un tampon, solde 1, une ligne wallet.update dans l'outbox", async () => {
    const f = await createLoyaltyFixture();
    const result = await scan(f);
    expect(result).toMatchObject({
      replay: false,
      card: { firstName: "Karim", balance: 1, goal: 10, rewardAvailable: false, rewardLabel: "Coupe offerte" },
    });
    const [tx] = await superDb.select().from(transactions).where(eq(transactions.id, result.transactionId));
    expect(tx).toMatchObject({
      type: "earn",
      delta: 1,
      method: "scan",
      staffId: f.staff.employee.id,
      deviceId: f.deviceId,
      storeId: f.storeId,
    });
    const outbox = await superDb.select().from(outboxEvents);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ merchantId: f.merchantId, kind: "wallet.update", payload: { cardId: f.cardId, reason: "earn" } });
    const [customer] = await superDb.select().from(customers).where(eq(customers.id, f.customerId));
    expect(customer?.lastVisitAt).not.toBeNull();
  });

  it("test 3 : même clé d'idempotence deux fois → une seule transaction, même réponse, replay", async () => {
    const f = await createLoyaltyFixture();
    const actor = f.actor();
    const first = await scan(f, actor);
    const second = await scan(f, actor);
    expect(second).toEqual({ ...first, replay: true });
    expect(await superDb.select().from(transactions)).toHaveLength(1);
    expect((await cardRow(f)).balance).toBe(1);
  });

  it("test 3 bis : même clé envoyée deux fois en même temps → une seule écriture", async () => {
    const f = await createLoyaltyFixture();
    const actor = f.actor();
    const results = await Promise.all([scan(f, actor), scan(f, actor)]);
    expect(results.map((r) => r.replay).sort()).toEqual([false, true]);
    expect(results[0]?.transactionId).toBe(results[1]?.transactionId);
    expect(await superDb.select().from(transactions)).toHaveLength(1);
  });

  it("test 4 : second tampon pendant le délai → COOLDOWN_ACTIVE avec retryAfter", async () => {
    const f = await createLoyaltyFixture({ cooldownMinutes: 120 });
    await scan(f);
    const error = await expectApiError(scan(f), "COOLDOWN_ACTIVE");
    expect(error.status).toBe(409);
    expect(error.extra.retryAfter).toBeGreaterThan(7100);
    expect(error.extra.retryAfter).toBeLessThanOrEqual(7200);
    expect((await cardRow(f)).balance).toBe(1);
  });

  it("le délai est écoulé : le tampon est accepté", async () => {
    const f = await createLoyaltyFixture({ cooldownMinutes: 120 });
    await scan(f);
    await superDb.update(transactions).set({ createdAt: ago(121) });
    expect((await scan(f)).card.balance).toBe(2);
  });

  it("une opération annulée ne compte pas dans le délai", async () => {
    const f = await createLoyaltyFixture({ cooldownMinutes: 120 });
    const first = await scan(f);
    await voidTransaction(f.actor(), { transactionId: first.transactionId });
    expect((await scan(f)).card.balance).toBe(1);
  });

  it("test 5 : 4e tampon du jour avec max_per_day = 3 → DAILY_LIMIT_REACHED", async () => {
    const f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 3 });
    for (let i = 0; i < 3; i++) await scan(f);
    const error = await expectApiError(scan(f), "DAILY_LIMIT_REACHED");
    expect(error.status).toBe(409);
    expect((await cardRow(f)).balance).toBe(3);
  });

  it("le plafond du jour suit minuit dans le fuseau du commerce", async () => {
    const tz = "Pacific/Kiritimati"; // UTC+14 : minuit local ≠ minuit UTC
    const localMidnight = sql`(date_trunc('day', now() AT TIME ZONE ${tz}) AT TIME ZONE ${tz})`;
    const f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 3, timezone: tz });
    const insertEarns = (createdAt: ReturnType<typeof sql>) =>
      superDb.insert(transactions).values(
        [1, 2, 3].map((i) => ({
          merchantId: f.merchantId,
          cardId: f.cardId,
          type: "earn" as const,
          delta: 1,
          method: "scan" as const,
          idempotencyKey: `${f.cardId}-${i}-${Math.random()}`,
          createdAt,
        })),
      );
    await insertEarns(sql`${localMidnight} - interval '1 minute'`); // la veille, heure locale
    await scan(f);
    await insertEarns(localMidnight); // aujourd'hui dès minuit, heure locale
    await expectApiError(scan(f), "DAILY_LIMIT_REACHED");
  });

  it("décision 2A : le tampon de bienvenue ne compte ni dans le délai ni dans le plafond", async () => {
    const f = await createLoyaltyFixture({ cooldownMinutes: 120, maxPerDay: 1 });
    await earn(f.actor(), { cardToken: f.cardToken, method: "enroll" });
    expect((await scan(f)).card.balance).toBe(2); // la visite du jour est tamponnée
    await expectApiError(scan(f), "COOLDOWN_ACTIVE"); // mais pas une seconde visite
  });

  it("test 6 : la carte d'un autre commerçant → CARD_NOT_FOUND, rien n'est modifié", async () => {
    const a = await createLoyaltyFixture();
    const b = await createLoyaltyFixture();
    await expectApiError(earn(a.actor(), { cardToken: b.cardToken, method: "scan" }), "CARD_NOT_FOUND");
    await expectApiError(redeem(a.actor(), { cardToken: b.cardToken, method: "scan" }), "CARD_NOT_FOUND");
    expect((await cardRow(b)).balance).toBe(0);
    expect(await superDb.select().from(transactions)).toHaveLength(0);
  });

  it("une carte expirée (client anonymisé) → CARD_NOT_FOUND", async () => {
    const f = await createLoyaltyFixture();
    await superDb.update(cards).set({ status: "expired" }).where(eq(cards.id, f.cardId));
    await expectApiError(scan(f), "CARD_NOT_FOUND");
  });

  it("franchir l'objectif signale la récompense à l'outbox", async () => {
    const f = await createLoyaltyFixture({ balance: 9 });
    const result = await scan(f);
    expect(result.card).toMatchObject({ balance: 10, rewardAvailable: true });
    expect(await outboxReasons(f)).toEqual(["reward"]);
  });
});

describe("programme à points", () => {
  it("sans montant → AMOUNT_REQUIRED ; avec montant → arrondi inférieur", async () => {
    const f = await createLoyaltyFixture({ type: "points", goal: 300, pointsPerUnit: "1.5" });
    await expectApiError(scan(f), "AMOUNT_REQUIRED");
    const result = await earn(f.actor(), { cardToken: f.cardToken, method: "scan", amount: 25.5 });
    expect(result.card.balance).toBe(38);
    const [tx] = await superDb.select().from(transactions);
    expect(tx?.amount).toBe("25.50");
  });

  it("montant > 1 000 € : alerte dans l'audit, sans bloquer", async () => {
    const f = await createLoyaltyFixture({ type: "points", goal: 300 });
    const result = await earn(f.actor(), { cardToken: f.cardToken, method: "scan", amount: 1500 });
    expect(result.card.balance).toBe(1500);
    const alerts = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "fraud.high_amount"));
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.metadata).toEqual({ amount: 1500 });
  });
});

describe("copie d'une requête arrivée pendant l'attente du verrou", () => {
  // L'original tient le verrou de la carte sans valider ; la copie (même clé) arrive, ne voit encore
  // rien et attend le verrou ; l'original valide. La copie doit rejouer la réponse au lieu
  // d'appliquer les règles à l'écriture de l'original (défaut trouvé par la CI GitHub).
  async function waitForBlockedQuery(): Promise<void> {
    for (let i = 0; i < 100; i++) {
      const [row] = await superSql<{ waiting: number }[]>`SELECT count(*)::int AS waiting FROM pg_locks WHERE NOT granted`;
      if ((row?.waiting ?? 0) > 0) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("la copie n'a jamais attendu le verrou");
  }

  async function raceWithHeldLock<T>(original: (tx: Tx) => Promise<T>, copy: () => Promise<T>, merchantId: string): Promise<[T, T]> {
    let lockHeld!: () => void;
    const held = new Promise<void>((resolve) => (lockHeld = resolve));
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const first = withMerchant(merchantId, async (tx) => {
      const result = await original(tx);
      lockHeld();
      await gate; // verrou toujours tenu, écriture pas encore validée
      return result;
    });
    await held;
    const second = copy();
    await waitForBlockedQuery(); // la copie est bien bloquée derrière le verrou de l'original
    release();
    return Promise.all([first, second]);
  }

  it("earn : la copie rejoue la réponse au lieu de répondre COOLDOWN_ACTIVE", async () => {
    const f = await createLoyaltyFixture({ cooldownMinutes: 120 });
    const actor = f.actor();
    const input = { cardToken: f.cardToken, method: "scan" as const };
    const [original, copy] = await raceWithHeldLock((tx) => earnWithinTx(tx, actor, input), () => earn(actor, input), f.merchantId);
    expect(copy).toEqual({ ...original, replay: true });
    expect(await superDb.select().from(transactions)).toHaveLength(1);
  });

  it("redeem : la copie rejoue la réponse au lieu de répondre REWARD_NOT_AVAILABLE", async () => {
    const f = await createLoyaltyFixture({ balance: 10 });
    const actor = f.actor();
    const input = { cardToken: f.cardToken, method: "scan" as const };
    const [original, copy] = await raceWithHeldLock((tx) => redeemWithinTx(tx, actor, input), () => redeem(actor, input), f.merchantId);
    expect(copy).toEqual({ ...original, replay: true });
    expect((await cardRow(f)).balance).toBe(0);
  });
});

describe("test 9 : concurrence", () => {
  it("20 tampons simultanés (délai 0, plafond 100) → solde 20 = somme des transactions", async () => {
    const f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100 });
    const started = Date.now();
    const results = await Promise.allSettled(Array.from({ length: 20 }, () => scan(f)));
    const elapsed = Date.now() - started;

    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected).toEqual([]);
    const card = await cardRow(f);
    const [sum] = await superDb
      .select({ total: sql<number>`COALESCE(SUM(${transactions.delta}), 0)::int`, count: sql<number>`count(*)::int` })
      .from(transactions)
      .where(and(eq(transactions.cardId, f.cardId), sql`${transactions.voidedAt} IS NULL`));
    expect(card.balance).toBe(20);
    expect(sum).toEqual({ total: 20, count: 20 });
    expect(await outboxReasons(f)).toHaveLength(20);
    // Résultat affiché pour le compte rendu de l'étape 3.
    console.log(
      `[concurrence] 20 earn simultanés en ${elapsed} ms : solde ${card.balance}, ` +
        `${sum?.count} transactions, somme ${sum?.total}, ${rejected.length} échec`,
    );
  });

  it("deux récompenses simultanées sur un solde de 10 : une seule passe", async () => {
    const f = await createLoyaltyFixture({ balance: 10 });
    const results = await Promise.allSettled([
      redeem(f.actor(), { cardToken: f.cardToken, method: "scan" }),
      redeem(f.actor(), { cardToken: f.cardToken, method: "scan" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const failure = results.find((r) => r.status === "rejected");
    expect(failure?.status === "rejected" && failure.reason).toMatchObject({ code: "REWARD_NOT_AVAILABLE" });
    expect((await cardRow(f)).balance).toBe(0);
  });
});

describe("test 7 : redeem", () => {
  it("solde insuffisant (9/10) → REWARD_NOT_AVAILABLE", async () => {
    const f = await createLoyaltyFixture({ balance: 9 });
    await expectApiError(redeem(f.actor(), { cardToken: f.cardToken, method: "scan" }), "REWARD_NOT_AVAILABLE");
  });

  it("solde 12/10 → 2 après la récompense, surplus conservé", async () => {
    const f = await createLoyaltyFixture({ balance: 12 });
    const result = await redeem(f.actor(), { cardToken: f.cardToken, method: "scan" });
    expect(result.card).toMatchObject({ balance: 2, rewardAvailable: false });
    const [tx] = await superDb.select().from(transactions).where(eq(transactions.id, result.transactionId));
    expect(tx).toMatchObject({ type: "redeem", delta: -10 });
    expect(await outboxReasons(f)).toEqual(["redeem"]);
  });

  it("idempotence : rejouer la clé ne donne pas deux récompenses", async () => {
    const f = await createLoyaltyFixture({ balance: 20 });
    const actor = f.actor();
    const first = await redeem(actor, { cardToken: f.cardToken, method: "scan" });
    const second = await redeem(actor, { cardToken: f.cardToken, method: "scan" });
    expect(second).toEqual({ ...first, replay: true });
    expect((await cardRow(f)).balance).toBe(10);
  });
});

describe("test 8 : void", () => {
  it("retire le delta et garde la ligne (voided_at, voided_by)", async () => {
    const f = await createLoyaltyFixture();
    const earned = await scan(f);
    const result = await voidTransaction(f.actor(), { transactionId: earned.transactionId });
    expect(result).toMatchObject({ voided: true, replay: false, card: { balance: 0 } });
    const [tx] = await superDb.select().from(transactions).where(eq(transactions.id, earned.transactionId));
    expect(tx?.voidedAt).not.toBeNull();
    expect(tx?.voidedBy).toBe(f.staff.employee.id);
    expect(await outboxReasons(f)).toEqual(["earn", "void"]);
    expect(await superDb.select().from(auditLogs).where(eq(auditLogs.action, "transaction.void"))).toHaveLength(1);
  });

  it("refusé après 5 minutes pour un employé (staff)", async () => {
    const f = await createLoyaltyFixture();
    const earned = await scan(f);
    await superDb.update(transactions).set({ createdAt: ago(6) });
    await expectApiError(voidTransaction(f.actor(), { transactionId: earned.transactionId }), "VOID_WINDOW_EXPIRED");
  });

  it("accepté après 5 minutes pour le patron", async () => {
    const f = await createLoyaltyFixture();
    const earned = await scan(f);
    await superDb.update(transactions).set({ createdAt: ago(60) });
    const result = await voidTransaction(f.actor("owner"), { transactionId: earned.transactionId });
    expect(result.card.balance).toBe(0);
  });

  it("un employé ne peut pas annuler l'opération d'un autre employé → FORBIDDEN", async () => {
    const f = await createLoyaltyFixture();
    const earned = await scan(f);
    const error = await expectApiError(
      voidTransaction(f.actor("otherStore"), { transactionId: earned.transactionId }),
      "FORBIDDEN",
    );
    expect(error.status).toBe(403);
  });

  it("déjà annulée → ALREADY_VOIDED ; rejouer la même clé → même réponse, replay", async () => {
    const f = await createLoyaltyFixture();
    const earned = await scan(f);
    const actor = f.actor();
    const first = await voidTransaction(actor, { transactionId: earned.transactionId });
    const replay = await voidTransaction(actor, { transactionId: earned.transactionId });
    expect(replay).toEqual({ ...first, replay: true });
    await expectApiError(voidTransaction(f.actor(), { transactionId: earned.transactionId }), "ALREADY_VOIDED");
    expect((await cardRow(f)).balance).toBe(0);
  });

  it("transaction inconnue ou d'un autre commerçant → TRANSACTION_NOT_FOUND", async () => {
    const a = await createLoyaltyFixture();
    const b = await createLoyaltyFixture();
    const earnedB = await scan(b);
    await expectApiError(voidTransaction(a.actor(), { transactionId: earnedB.transactionId }), "TRANSACTION_NOT_FOUND");
    await expectApiError(
      voidTransaction(a.actor(), { transactionId: "00000000-0000-4000-8000-000000000000" }),
      "TRANSACTION_NOT_FOUND",
    );
  });

  it("décision 1A : annuler un tampon déjà utilisé rend le solde négatif, journal exact", async () => {
    const f = await createLoyaltyFixture({ goal: 2, cooldownMinutes: 0 });
    const firstEarn = await scan(f);
    await scan(f);
    await redeem(f.actor(), { cardToken: f.cardToken, method: "scan" });
    const result = await voidTransaction(f.actor(), { transactionId: firstEarn.transactionId });
    expect(result.card.balance).toBe(-1);
    expect(await findBalanceDiscrepancies(f.merchantId)).toEqual([]);
  });
});

describe("test 10 : objectif figé sur la carte", () => {
  it("modifier programs.goal ne change ni cards.goal ni le droit à la récompense", async () => {
    const f = await createLoyaltyFixture({ balance: 7 });
    await superDb.update(programs).set({ goal: 5 }).where(eq(programs.id, f.programId));
    expect((await cardRow(f)).goal).toBe(10);
    await expectApiError(redeem(f.actor(), { cardToken: f.cardToken, method: "scan" }), "REWARD_NOT_AVAILABLE");
    const result = await scan(f);
    expect(result.card).toMatchObject({ balance: 8, goal: 10, rewardAvailable: false });
  });
});

describe("adjust (tableau de bord)", () => {
  const owner = (f: LoyaltyFixture, idempotencyKey = crypto.randomUUID()) => ({
    merchantId: f.merchantId,
    auditActor: "owner:00000000-0000-4000-8000-000000000001",
    staffId: null,
    idempotencyKey,
  });

  it("raison de moins de 5 caractères ou delta nul → INVALID_INPUT", async () => {
    const f = await createLoyaltyFixture();
    await expectApiError(adjust(owner(f), { cardId: f.cardId, delta: 2, reason: "ok" }), "INVALID_INPUT");
    await expectApiError(adjust(owner(f), { cardId: f.cardId, delta: 0, reason: "geste commercial" }), "INVALID_INPUT");
  });

  it("corrige le solde, trace la raison dans le journal et l'audit, prévient l'outbox", async () => {
    const f = await createLoyaltyFixture();
    const result = await adjust(owner(f), { cardId: f.cardId, delta: 3, reason: "  carte papier reprise  " });
    expect(result.card.balance).toBe(3);
    const [tx] = await superDb.select().from(transactions).where(eq(transactions.id, result.transactionId));
    expect(tx).toMatchObject({ type: "adjust", delta: 3, method: "dashboard", reason: "carte papier reprise" });
    const [audit] = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "balance.adjust"));
    expect(audit?.actor).toBe("owner:00000000-0000-4000-8000-000000000001");
    expect(await outboxReasons(f)).toEqual(["adjust"]);
  });
});

describe("contrôle des soldes", () => {
  it("aucun écart après un mélange d'opérations ; un écart provoqué est détecté", async () => {
    const f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100, balance: 9 });
    const earned = await scan(f);
    await scan(f);
    await redeem(f.actor(), { cardToken: f.cardToken, method: "scan" });
    await voidTransaction(f.actor(), { transactionId: earned.transactionId });
    expect(await findBalanceDiscrepancies(f.merchantId)).toEqual([]);

    await superDb.update(cards).set({ balance: 42 }).where(eq(cards.id, f.cardId));
    expect(await findBalanceDiscrepancies(f.merchantId)).toEqual([{ cardId: f.cardId, balance: 42, computed: 0 }]);
  });
});
