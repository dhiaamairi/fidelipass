// Parrainage : lien du parrain à l'inscription, bonus au parrain ET au filleul au premier passage
// du filleul (même transaction SQL que le tampon), une seule fois, annulé avec ce passage.
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getCard } from "@/app/api/v1/public/cards/[id]/route";
import { POST as enroll } from "@/app/api/v1/public/enroll/route";
import { signCustomerToken } from "@/lib/auth/customer";
import { auditLogs, cards, customers, outboxEvents, programs, transactions } from "@/lib/db/schema";
import { earn, voidTransaction } from "@/lib/loyalty/transactions";
import { outboxHandlers } from "@/lib/outbox/handlers";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { afterMock } = vi.hoisted(() => ({ afterMock: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: afterMock }));

setupTestDatabase();

const CODE = "parrain-123";
let f: LoyaltyFixture; // Karim, le parrain

beforeEach(async () => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  f = await createLoyaltyFixture({ cooldownMinutes: 120, maxPerDay: 3, balance: 2 });
  await superDb.update(cards).set({ referralCode: CODE }).where(eq(cards.id, f.cardId));
  await superDb.update(programs).set({ referralEnabled: true }).where(eq(programs.id, f.programId)); // option du commerçant
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function enrollFriend(referralCode?: string, phone = "06 98 76 54 32") {
  const res = await call(enroll, {
    method: "POST",
    headers: { "x-forwarded-for": "198.51.100.50" },
    body: { slug: f.slug, firstName: "Inès", phone, consentMarketing: false, ...(referralCode ? { referralCode } : {}) },
  });
  expect(res.status).toBe(201);
  const [card] = await superDb.select().from(cards).where(eq(cards.id, res.body.cardId as string));
  if (!card) throw new Error("carte du filleul introuvable");
  return card;
}

const balanceOf = async (cardId: string) => (await superDb.select({ balance: cards.balance }).from(cards).where(eq(cards.id, cardId)))[0]?.balance;
const referralRows = () => superDb.select().from(transactions).where(eq(transactions.method, "referral"));

describe("inscription par le lien d'un parrain", () => {
  it("le filleul est relié à la carte du parrain ; un code inconnu n'empêche pas l'inscription", async () => {
    const friend = await enrollFriend(CODE);
    const [customer] = await superDb.select().from(customers).where(eq(customers.id, friend.customerId));
    expect(customer?.referredByCardId).toBe(f.cardId);
    expect(friend.referralCode).toMatch(/^[A-Za-z0-9_-]{8}$/); // chaque nouvelle carte a son propre lien

    const other = await enrollFriend("inconnu-999", "06 11 11 11 11");
    const [otherCustomer] = await superDb.select().from(customers).where(eq(customers.id, other.customerId));
    expect(otherCustomer?.referredByCardId).toBeNull();
  });
});

describe("bonus au premier passage du filleul", () => {
  it("+1 au filleul ET au parrain, dans la même transaction, une seule fois", async () => {
    const friend = await enrollFriend(CODE);
    const first = await earn(f.actor(), { cardToken: friend.qrToken, method: "scan" });
    expect(first.referralBonus).toBe(1);
    expect(first.card.balance).toBe(2); // 1 tampon du passage + 1 de parrainage
    expect(await balanceOf(f.cardId)).toBe(3); // parrain : 2 + 1

    const rows = await referralRows();
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.reason === `referral:${first.transactionId}` && r.staffId === null && r.delta === 1)).toBe(true);
    const [audit] = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "referral.reward"));
    expect(audit?.metadata).toEqual({ bonus: 1, sponsorCard: f.cardId });
    const sponsorEvents = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "wallet.update"));
    expect(sponsorEvents.some((e) => (e.payload as { cardId: string; reason: string }).cardId === f.cardId && (e.payload as { reason: string }).reason === "referral")).toBe(true);

    // Second passage (le délai est levé) : plus de bonus.
    await superDb.update(programs).set({ cooldownMinutes: 0 }).where(eq(programs.id, f.programId));
    const second = await earn(f.actor(), { cardToken: friend.qrToken, method: "scan" });
    expect(second.referralBonus).toBeUndefined();
    expect(await referralRows()).toHaveLength(2);
  });

  it("le bonus ne compte pas comme un passage du parrain (délai, plafond du jour)", async () => {
    const friend = await enrollFriend(CODE);
    await earn(f.actor(), { cardToken: friend.qrToken, method: "scan" });
    const sponsorVisit = await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
    expect(sponsorVisit.card.balance).toBe(4);
  });

  it("option coupée par le commerçant : rien, et le bonus reste possible s'il la rallume", async () => {
    await superDb.update(programs).set({ referralEnabled: false, cooldownMinutes: 0 }).where(eq(programs.id, f.programId));
    const friend = await enrollFriend(CODE);
    expect((await earn(f.actor(), { cardToken: friend.qrToken, method: "scan" })).referralBonus).toBeUndefined();
    await superDb.update(programs).set({ referralEnabled: true, referralBonus: 2 }).where(eq(programs.id, f.programId));
    expect((await earn(f.actor(), { cardToken: friend.qrToken, method: "scan" })).referralBonus).toBe(2);
    expect(await balanceOf(f.cardId)).toBe(4);
  });

  it("parrain dont la carte est expirée : seul le filleul reçoit le bonus", async () => {
    const friend = await enrollFriend(CODE);
    await superDb.update(cards).set({ status: "expired" }).where(eq(cards.id, f.cardId));
    const result = await earn(f.actor(), { cardToken: friend.qrToken, method: "scan" });
    expect(result.referralBonus).toBe(1);
    expect(await referralRows()).toHaveLength(1);
    expect(await balanceOf(f.cardId)).toBe(2);
  });

  it("passage annulé : les deux bonus aussi, et le prochain vrai passage les redonne", async () => {
    await superDb.update(programs).set({ cooldownMinutes: 0 }).where(eq(programs.id, f.programId));
    const friend = await enrollFriend(CODE);
    const first = await earn(f.actor(), { cardToken: friend.qrToken, method: "scan" });
    await voidTransaction(f.actor(), { transactionId: first.transactionId });
    expect(await balanceOf(friend.id)).toBe(0);
    expect(await balanceOf(f.cardId)).toBe(2);
    expect((await referralRows()).every((r) => r.voidedAt !== null)).toBe(true);
    const [customer] = await superDb.select().from(customers).where(eq(customers.id, friend.customerId));
    expect(customer?.referralRewardedAt).toBeNull();

    const again = await earn(f.actor(), { cardToken: friend.qrToken, method: "scan" });
    expect(again.referralBonus).toBe(1);
    expect(await balanceOf(f.cardId)).toBe(3);
    const active = await superDb.select().from(transactions).where(and(eq(transactions.method, "referral")));
    expect(active.filter((r) => r.voidedAt === null)).toHaveLength(2);
  });
});

describe("parrain prévenu, lien sur la carte", () => {
  it("message « Merci pour le parrainage » écrit sur la carte du parrain", async () => {
    await outboxHandlers["wallet.update"].run({ cardId: f.cardId, reason: "referral" }, { merchantId: f.merchantId, eventId: 1 });
    const [card] = await superDb.select({ lastMessage: cards.lastMessage }).from(cards).where(eq(cards.id, f.cardId));
    expect(card?.lastMessage).toBe("Votre ami est passé chez Comptoir Test : votre bonus est sur votre carte.");
  });

  it("la carte web donne le lien de parrainage, sauf si le commerce l'a coupé", async () => {
    const cookie = `fp_customer=${await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId })}`;
    expect((await call(getCard, { headers: { cookie }, params: { id: f.cardId } })).body).toMatchObject({ referral: { bonus: 1, slug: f.slug, code: CODE } });
    await superDb.update(programs).set({ referralEnabled: false }).where(eq(programs.id, f.programId));
    expect((await call(getCard, { headers: { cookie }, params: { id: f.cardId } })).body).toMatchObject({ referral: null });
  });
});
