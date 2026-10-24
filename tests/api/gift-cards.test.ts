// Cartes cadeaux (offre Pro) : réglages, vente au comptoir, débits, rejeu, solde insuffisant,
// expiration, annulations, hors offre Pro, page publique, isolation entre commerces, journal non
// modifiable et contrôle des soldes.
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { GET as counterGiftSettings, POST as sellRoute } from "@/app/api/v1/counter/gift-cards/route";
import { GET as counterGiftCard } from "@/app/api/v1/counter/gift-cards/[code]/route";
import { POST as redeemRoute } from "@/app/api/v1/counter/gift-cards/[code]/redeem/route";
import { POST as voidRoute } from "@/app/api/v1/counter/gift-cards/[code]/void/route";
import { GET as dashboardGifts, PATCH as cancelRoute, PUT as settingsRoute } from "@/app/api/v1/dashboard/gift-cards/route";
import { GET as publicGiftCard } from "@/app/api/v1/public/gift-cards/[slug]/[code]/route";
import { giftCardOperations, giftCards, merchants, subscriptions } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { redeemGiftCard, voidGiftOperation } from "@/lib/loyalty/gift-cards";
import { findGiftCardDiscrepancies } from "@/lib/loyalty/reconcile";
import { superDb, superSql, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";
import { catchPgError, PG } from "../helpers/pg-error";

const { owner } = vi.hoisted(() => ({ owner: { user: null as { id: string; email: string | null } | null } }));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  resolveOwnerSession: async () => ({ user: owner.user, setCookies: [] }),
}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));

setupTestDatabase();

type GiftCardBody = { code: string; balanceCents: number; initialCents: number; expiresAt: string; state: string; recent: { operationId: string; kind: string; voided: boolean }[] };
type SaleBody = { giftCard: GiftCardBody; path: string; replay: boolean };
type OperationBody = { operationId: string; giftCard: GiftCardBody; replay: boolean };

let f: LoyaltyFixture;
let token: string;

async function signInOwner(merchantId: string) {
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
}

async function staffSession(fixture: LoyaltyFixture, who: "employee" | "owner" = "employee"): Promise<string> {
  const res = await call(login, { method: "POST", headers: counterHeaders(fixture.deviceToken, { idempotencyKey: false }), body: { pin: fixture.staff[who].pin } });
  return String(res.body.sessionToken);
}

const enable = (body: Record<string, unknown> = {}) =>
  call(settingsRoute, { method: "PUT", body: { enabled: true, validityMonths: 12, presets: [2000, 3000, 5000], ...body } });

const sell = (amountCents: number, key?: string, session = token, fixture = f) =>
  call(sellRoute, { method: "POST", headers: counterHeaders(fixture.deviceToken, { session, idempotencyKey: key }), body: { amountCents } });

const redeem = (code: string, amountCents: number, key?: string, session = token, fixture = f) =>
  call(redeemRoute, { method: "POST", headers: counterHeaders(fixture.deviceToken, { session, idempotencyKey: key }), params: { code }, body: { amountCents } });

const voidOp = (code: string, operationId: string, session = token) =>
  call(voidRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session }), params: { code }, body: { operationId } });

async function soldCard(amountCents = 5000): Promise<GiftCardBody> {
  const res = await sell(amountCents);
  expect(res.status).toBe(201);
  return (res.body as unknown as SaleBody).giftCard;
}

const essential = () => superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "active" });

beforeEach(async () => {
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100 });
  await signInOwner(f.merchantId);
  token = await staffSession(f);
});

describe("réglages du commerçant", () => {
  it("vente coupée par défaut ; l'activer demande l'offre Pro, la couper reste permis", async () => {
    expect((await call(dashboardGifts)).body).toMatchObject({ settings: { enabled: false, validityMonths: 12, presets: [2000, 3000, 5000] }, allowed: true });
    expect((await enable({ validityMonths: 2 })).status).toBe(400);
    expect((await enable({ presets: [50] })).status).toBe(400);
    expect((await enable({ presets: [1000, 2000, 3000, 4000, 5000, 6000, 7000] })).status).toBe(400);
    const saved = await enable({ validityMonths: 6, presets: [5000, 2000, 2000] });
    expect(saved.body).toEqual({ enabled: true, validityMonths: 6, presets: [2000, 5000] });
    await essential();
    expect((await enable()).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
    expect((await enable({ enabled: false })).status).toBe(200);
  });

  it("la tablette sait si elle peut vendre, et propose la saisie d'un code dès qu'une carte peut servir", async () => {
    const settings = () => call(counterGiftSettings, { headers: counterHeaders(f.deviceToken, { session: token, idempotencyKey: false }) });
    expect((await settings()).body).toEqual({ sell: false, redeemable: false, presets: [2000, 3000, 5000], validityMonths: 12 });
    await enable();
    await soldCard();
    expect((await settings()).body).toMatchObject({ sell: true, redeemable: true });
  });
});

describe("vente au comptoir", () => {
  it("refusée tant que la vente est coupée ; jamais sans Idempotency-Key", async () => {
    expect((await sell(5000)).body).toMatchObject({ error: { code: "GIFT_CARDS_DISABLED" } });
    await enable();
    const noKey = await call(sellRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session: token, idempotencyKey: false }), body: { amountCents: 5000 } });
    expect(noKey.body).toMatchObject({ error: { code: "IDEMPOTENCY_KEY_REQUIRED" } });
    expect((await sell(50)).status).toBe(400);
    expect((await sell(100_001)).status).toBe(400);
    expect((await sell(12.5)).status).toBe(400);
  });

  it("une carte de 50 € : code lisible, solde plein, valable jusqu'à la fin du jour 12 mois plus tard ; rejouer ne vend pas deux cartes", async () => {
    await enable();
    const key = crypto.randomUUID();
    const first = await sell(5000, key);
    expect(first.status).toBe(201);
    const sale = first.body as unknown as SaleBody;
    expect(sale.giftCard).toMatchObject({ balanceCents: 5000, initialCents: 5000, state: "active", recent: [{ kind: "sell", voided: false }] });
    expect(sale.giftCard.code).toMatch(/^[A-HJKMNP-Z2-9]{10}$/);
    expect(sale.path).toBe(`/g/${f.slug}/${sale.giftCard.code}`);
    const [expected] = await superSql<{ e: string | Date }[]>`
      SELECT (date_trunc('day', now() AT TIME ZONE 'Europe/Paris') + interval '12 months 1 day') AT TIME ZONE 'Europe/Paris' AS e`;
    expect(new Date(sale.giftCard.expiresAt).getTime()).toBe(new Date(expected?.e ?? 0).getTime());

    const again = await sell(5000, key);
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ replay: true, giftCard: { code: sale.giftCard.code } });
    expect(await superDb.select().from(giftCards)).toHaveLength(1);
    expect(await superDb.select().from(giftCardOperations)).toHaveLength(1);
  });

  it("deux envois simultanés de la même clé : une seule carte", async () => {
    await enable();
    const key = crypto.randomUUID();
    const results = await Promise.all([sell(3000, key), sell(3000, key), sell(3000, key)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(await superDb.select().from(giftCards)).toHaveLength(1);
  });

  it("hors offre Pro, plus de vente", async () => {
    await enable();
    await essential();
    expect((await sell(5000)).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
  });
});

describe("débit", () => {
  beforeEach(async () => {
    await enable();
  });

  it("en plusieurs fois ; au-delà du solde : refusé ; rejouer ne débite pas deux fois", async () => {
    const card = await soldCard(5000);
    const key = crypto.randomUUID();
    const first = await redeem(card.code, 1250, key);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ giftCard: { balanceCents: 3750, state: "active" }, replay: false });
    const replay = await redeem(card.code, 1250, key);
    expect(replay.status).toBe(200);
    expect(replay.body).toMatchObject({ giftCard: { balanceCents: 3750 }, replay: true });

    expect((await redeem(card.code, 3751)).body).toMatchObject({ error: { code: "GIFT_CARD_BALANCE_TOO_LOW" } });
    expect((await redeem(card.code, 3750)).body).toMatchObject({ giftCard: { balanceCents: 0, state: "empty" } });
    expect((await redeem(card.code, 100)).body).toMatchObject({ error: { code: "GIFT_CARD_BALANCE_TOO_LOW" } });
    expect(await findGiftCardDiscrepancies(f.merchantId)).toEqual([]);
  });

  it("code saisi avec tirets et minuscules, ou lu dans le QR « fg: » ; code inconnu : 404", async () => {
    const card = await soldCard(2000);
    const typed = `${card.code.slice(0, 5)}-${card.code.slice(5)}`.toLowerCase();
    const read = await call(counterGiftCard, { headers: counterHeaders(f.deviceToken, { session: token, idempotencyKey: false }), params: { code: typed } });
    expect(read.body).toMatchObject({ code: card.code, balanceCents: 2000 });
    expect((await redeem(`fg:${card.code}`, 500)).status).toBe(201);
    expect((await redeem("ABCDEFGHJK", 500)).body).toMatchObject({ error: { code: "GIFT_CARD_NOT_FOUND" } });
    expect((await redeem("ABC", 500)).status).toBe(400);
  });

  it("débits simultanés : la carte verrouillée ne passe jamais sous zéro", async () => {
    const card = await soldCard(5000);
    const results = await Promise.all(Array.from({ length: 8 }, () => redeem(card.code, 1000)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(5);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    const [row] = await superDb.select().from(giftCards);
    expect(row?.balanceCents).toBe(0);
    expect(await findGiftCardDiscrepancies(f.merchantId)).toEqual([]);
  });

  it("carte expirée : refusée au comptoir et signalée sur sa page", async () => {
    const card = await soldCard(5000);
    await superDb.update(giftCards).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await redeem(card.code, 100)).body).toMatchObject({ error: { code: "GIFT_CARD_EXPIRED" } });
    const page = await call(publicGiftCard, { params: { slug: f.slug, code: card.code } });
    expect(page.body).toMatchObject({ state: "expired", balanceCents: 5000 });
    expect((await call(dashboardGifts)).body).toMatchObject({ totals: { outstandingCents: 0, expiredCents: 5000 } });
  });

  it("une carte vendue reste utilisable hors offre Pro et vente coupée (règle 8)", async () => {
    const card = await soldCard(5000);
    await enable({ enabled: false });
    await essential();
    expect((await redeem(card.code, 1000)).status).toBe(201);
  });
});

describe("annulations", () => {
  beforeEach(async () => {
    await enable();
  });

  it("l'employé annule son débit : solde rendu, ligne « void » ajoutée, une seule fois", async () => {
    const card = await soldCard(5000);
    const debit = (await redeem(card.code, 2000)).body as unknown as OperationBody;
    const undone = await voidOp(card.code, debit.operationId);
    expect(undone.status).toBe(200);
    expect(undone.body).toMatchObject({ giftCard: { balanceCents: 5000, recent: [{ kind: "redeem", voided: true }, { kind: "sell", voided: false }] } });
    expect((await voidOp(card.code, debit.operationId)).body).toMatchObject({ error: { code: "ALREADY_VOIDED" } });
    const kinds = (await superDb.select({ kind: giftCardOperations.kind }).from(giftCardOperations)).map((r) => r.kind).sort();
    expect(kinds).toEqual(["redeem", "sell", "void"]);
    expect(await findGiftCardDiscrepancies(f.merchantId)).toEqual([]);
  });

  it("un employé n'annule ni l'opération d'un autre, ni après 5 minutes ; le patron, si", async () => {
    const card = await soldCard(5000);
    const debit = (await redeem(card.code, 2000)).body as unknown as OperationBody;
    await expect(voidGiftOperation(f.actor("otherStore"), { code: card.code, operationId: debit.operationId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await superDb.update(giftCardOperations).set({ createdAt: sql`now() - interval '6 minutes'` }).where(eq(giftCardOperations.id, debit.operationId));
    expect((await voidOp(card.code, debit.operationId)).body).toMatchObject({ error: { code: "VOID_WINDOW_EXPIRED" } });
    const boss = await staffSession(f, "owner");
    expect((await voidOp(card.code, debit.operationId, boss)).body).toMatchObject({ giftCard: { balanceCents: 5000 } });
  });

  it("vente annulée : seulement si rien n'a été dépensé, et la carte ne sert plus", async () => {
    const card = await soldCard(5000);
    const sale = card.recent[0]?.operationId ?? "";
    const debit = (await redeem(card.code, 1000)).body as unknown as OperationBody;
    expect((await voidOp(card.code, sale)).body).toMatchObject({ error: { code: "GIFT_CARD_IN_USE" } });
    await voidOp(card.code, debit.operationId);
    const canceled = await voidOp(card.code, sale);
    expect(canceled.body).toMatchObject({ giftCard: { balanceCents: 0, state: "canceled" } });
    expect((await redeem(card.code, 100)).body).toMatchObject({ error: { code: "GIFT_CARD_CANCELED" } });
    expect((await call(dashboardGifts)).body).toMatchObject({ totals: { count: 0, soldCents: 0, redeemedCents: 0, outstandingCents: 0 } });
    expect(await findGiftCardDiscrepancies(f.merchantId)).toEqual([]);
  });

  it("le patron annule une carte depuis le tableau de bord, même abonnement suspendu", async () => {
    const card = await soldCard(5000);
    await redeem(card.code, 1500);
    const overview = (await call(dashboardGifts)).body as { totals: Record<string, number>; cards: { id: string; state: string }[] };
    expect(overview.totals).toEqual({ count: 1, soldCents: 5000, redeemedCents: 1500, outstandingCents: 3500, expiredCents: 0 });
    const id = overview.cards[0]?.id ?? "";
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "pro", status: "paused" });
    expect((await enable()).status).toBe(402);
    expect((await call(cancelRoute, { method: "PATCH", body: { id, canceled: true } })).status).toBe(200);
    expect((await call(dashboardGifts)).body).toMatchObject({ cards: [{ id, state: "canceled" }], totals: { outstandingCents: 0 } });
    expect((await redeem(card.code, 100)).body).toMatchObject({ error: { code: "GIFT_CARD_CANCELED" } });
  });
});

describe("page publique /g/{slug}/{code}", () => {
  it("commerce, solde et fin de validité, rien de personnel ; mauvais commerce : introuvable", async () => {
    await enable();
    const card = await soldCard(3000);
    await redeem(card.code, 1000);
    const page = await call(publicGiftCard, { params: { slug: f.slug, code: card.code } });
    expect(page.status).toBe(200);
    expect(page.body).toMatchObject({ merchant: { name: "Comptoir Test", slug: f.slug }, code: card.code, balanceCents: 2000, initialCents: 3000, state: "active" });
    expect(Object.keys(page.body).sort()).toEqual(["balanceCents", "code", "expiresAt", "initialCents", "merchant", "state"]);

    const other = await createLoyaltyFixture();
    expect((await call(publicGiftCard, { params: { slug: other.slug, code: card.code } })).body).toMatchObject({ error: { code: "GIFT_CARD_NOT_FOUND" } });
    expect((await call(publicGiftCard, { params: { slug: "inconnu", code: card.code } })).body).toMatchObject({ error: { code: "GIFT_CARD_NOT_FOUND" } });
  });

  it("lecture limitée par IP : on ne peut pas essayer des codes au hasard", async () => {
    const headers = { "x-forwarded-for": "203.0.113.7" };
    for (let i = 0; i < 30; i++) {
      expect((await call(publicGiftCard, { headers, params: { slug: f.slug, code: "ABCDEFGHJK" } })).status).toBe(404);
    }
    expect((await call(publicGiftCard, { headers, params: { slug: f.slug, code: "ABCDEFGHJK" } })).status).toBe(429);
  });
});

describe("isolation et journal", () => {
  it("la carte cadeau d'un commerce est introuvable depuis la tablette d'un autre", async () => {
    await enable();
    const card = await soldCard(5000);
    const other = await createLoyaltyFixture();
    const otherToken = await staffSession(other);
    expect((await redeem(card.code, 100, undefined, otherToken, other)).body).toMatchObject({ error: { code: "GIFT_CARD_NOT_FOUND" } });
    const read = await call(counterGiftCard, { headers: counterHeaders(other.deviceToken, { session: otherToken, idempotencyKey: false }), params: { code: card.code } });
    expect(read.body).toMatchObject({ error: { code: "GIFT_CARD_NOT_FOUND" } });
    await expect(redeemGiftCard(other.actor(), { code: card.code, amountCents: 100 })).rejects.toMatchObject({ code: "GIFT_CARD_NOT_FOUND" });
    await withMerchant(other.merchantId, async (tx) => {
      expect(await tx.select().from(giftCards)).toEqual([]);
      expect(await tx.select().from(giftCardOperations)).toEqual([]);
    });
  });

  it("le journal ne se modifie ni ne se supprime ; un écart de solde est détecté", async () => {
    await enable();
    const card = await soldCard(5000);
    expect(await catchPgError(() => withMerchant(f.merchantId, (tx) => tx.delete(giftCardOperations)))).toBe(PG.insufficientPrivilege);
    expect(await catchPgError(() => withMerchant(f.merchantId, (tx) => tx.update(giftCardOperations).set({ deltaCents: 1 })))).toBe(PG.insufficientPrivilege);
    expect(await findGiftCardDiscrepancies(f.merchantId)).toEqual([]);
    await superDb.update(giftCards).set({ balanceCents: 4000 });
    expect(await findGiftCardDiscrepancies(f.merchantId)).toMatchObject([{ balanceCents: 4000, computedCents: 5000 }]);
    expect(card.code).toBeTruthy();
  });
});
