// Corrections après l'audit de logique du 2026-10-24 : points nuls, tampons de bienvenue, écritures
// de sécurité permises même suspendu, accord aux offres retirable, effacement complet, outbox
// interrompue, jetons Apple refusés, quota Google rendu.
import { and, eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as consentRoute } from "@/app/api/v1/public/me/consent/route";
import { PATCH as patchDevice } from "@/app/api/v1/dashboard/devices/route";
import { PATCH as patchProgram } from "@/app/api/v1/dashboard/program/route";
import { PATCH as patchStaff } from "@/app/api/v1/dashboard/staff/route";
import { signCustomerToken } from "@/lib/auth/customer";
import { auditLogs, cards, customers, devices, merchants, notificationQuota, outboxEvents, programs, staff, subscriptions, transactions, walletRegistrations } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { earn } from "@/lib/loyalty/transactions";
import { dispatchOutbox, MAX_OUTBOX_ATTEMPTS } from "@/lib/outbox/dispatch";
import { eraseCustomer } from "@/lib/privacy/erase";
import { pushAppleUpdate } from "@/lib/wallet/apple-updates";
import { releaseNotificationQuota, tryConsumeNotificationQuota } from "@/lib/wallet/quota";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { owner } = vi.hoisted(() => ({ owner: { user: null as { id: string; email: string | null } | null } }));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  resolveOwnerSession: async () => ({ user: owner.user, setCookies: [] }),
}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));

setupTestDatabase();

let f: LoyaltyFixture;

async function setup(options: Parameters<typeof createLoyaltyFixture>[0] = {}) {
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100, ...options });
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
}

beforeEach(async () => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  await setup();
});
afterEach(() => vi.restoreAllMocks());

describe("règles du programme", () => {
  it("points arrondis à 0 (petit achat) : 400 AMOUNT_TOO_LOW, rien n'est enregistré", async () => {
    await setup({ type: "points", pointsPerUnit: "1", goal: 100 });
    await expect(earn(f.actor("employee"), { cardToken: f.cardToken, method: "scan", amount: 0.5 })).rejects.toMatchObject({ code: "AMOUNT_TOO_LOW" });
    const rows = await superDb.select().from(transactions).where(and(eq(transactions.cardId, f.cardId), eq(transactions.type, "earn")));
    expect(rows.filter((row) => row.method === "scan")).toHaveLength(0);
  });

  it("0 point par euro refusé", async () => {
    const res = await call(patchProgram, { method: "PATCH", body: { pointsPerUnit: "0" } });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "pointsPerUnit" }] } });
  });

  it("tampons de bienvenue au moins égaux à l'objectif : refusé, rien n'est changé", async () => {
    const res = await call(patchProgram, { method: "PATCH", body: { goal: 3, welcomeStamps: 3 } });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "welcomeStamps" }] } });
    const [program] = await superDb.select().from(programs).where(eq(programs.id, f.programId));
    expect(program?.goal).not.toBe(3);
    expect((await call(patchProgram, { method: "PATCH", body: { goal: 4, welcomeStamps: 3 } })).status).toBe(200);
  });
});

describe("abonnement suspendu : la sécurité reste possible", () => {
  beforeEach(async () => {
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "paused" });
  });

  it("révoquer une tablette et désactiver un employé : permis", async () => {
    expect((await call(patchDevice, { method: "PATCH", body: { id: f.deviceId, revoked: true } })).status).toBe(200);
    const [device] = await superDb.select().from(devices).where(eq(devices.id, f.deviceId));
    expect(device?.revokedAt).not.toBeNull();
    expect((await call(patchStaff, { method: "PATCH", body: { id: f.staff.employee.id, active: false } })).status).toBe(200);
    const [employee] = await superDb.select().from(staff).where(eq(staff.id, f.staff.employee.id));
    expect(employee?.active).toBe(false);
  });

  it("modification vide (identifiant seul) : 400 et non une erreur 500", async () => {
    expect((await call(patchStaff, { method: "PATCH", body: { id: f.staff.employee.id } })).status).toBe(400);
    expect((await call(patchDevice, { method: "PATCH", body: { id: f.deviceId } })).status).toBe(400);
  });
});

describe("accord aux offres depuis la carte", () => {
  const cookie = async () => `fp_customer=${await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId })}`;
  const consent = async () => (await superDb.select({ at: customers.consentMarketingAt }).from(customers).where(eq(customers.id, f.customerId)))[0]?.at;

  it("retiré puis redonné, chaque changement inscrit au journal", async () => {
    await superDb.update(customers).set({ consentMarketingAt: sql`now()` }).where(eq(customers.id, f.customerId));
    const off = await call(consentRoute, { method: "POST", headers: { cookie: await cookie() }, body: { marketing: false } });
    expect(off.body).toEqual({ marketing: false });
    expect(await consent()).toBeNull();
    await call(consentRoute, { method: "POST", headers: { cookie: await cookie() }, body: { marketing: true } });
    expect(await consent()).not.toBeNull();
    const actions = (await superDb.select({ action: auditLogs.action }).from(auditLogs).where(eq(auditLogs.target, `customer:${f.customerId}`))).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(["consent.withdrawn", "consent.given"]));
  });

  it("sans cookie client : 401", async () => {
    expect((await call(consentRoute, { method: "POST", body: { marketing: false } })).status).toBe(401);
  });
});

describe("effacement d'un client", () => {
  it("le dernier message de la carte et les e-mails en attente vers son adresse disparaissent", async () => {
    await superDb.update(customers).set({ email: "karim@exemple.fr" }).where(eq(customers.id, f.customerId));
    await superDb.update(cards).set({ lastMessage: "Karim, plus qu'un tampon !" }).where(eq(cards.id, f.cardId));
    await superDb.insert(outboxEvents).values({ merchantId: f.merchantId, kind: "email.send", payload: { to: "karim@exemple.fr", template: "otp" } });
    await eraseCustomer(f.merchantId, f.customerId, "system");
    const [card] = await superDb.select().from(cards).where(eq(cards.id, f.cardId));
    expect(card?.lastMessage).toBeNull();
    const pendingEmails = await superDb.select().from(outboxEvents).where(and(eq(outboxEvents.kind, "email.send"), sql`${outboxEvents.payload}->>'to' = 'karim@exemple.fr'`));
    expect(pendingEmails).toHaveLength(0);
  });
});

describe("outbox : événement interrompu à chaque essai", () => {
  it(`après ${MAX_OUTBOX_ATTEMPTS} réservations sans résultat, l'événement passe en échec au lieu d'être repris sans fin`, async () => {
    const [stuck] = await superDb
      .insert(outboxEvents)
      .values({ merchantId: f.merchantId, kind: "wallet.refresh", payload: { cardIds: [f.cardId] }, attempts: MAX_OUTBOX_ATTEMPTS, nextRunAt: sql`now() - interval '1 minute'` })
      .returning({ id: outboxEvents.id });
    const report = await dispatchOutbox(10, {} as never);
    expect(report.failed).toBeGreaterThanOrEqual(1);
    const [row] = await superDb.select().from(outboxEvents).where(eq(outboxEvents.id, stuck?.id ?? 0));
    expect(row?.status).toBe("failed");
  });
});

describe("Apple : jeton refusé", () => {
  it("400 (BadDeviceToken) : l'enregistrement est supprimé, sans erreur qui bloquerait l'événement", async () => {
    vi.stubEnv("APPLE_PASS_CERT", "certificat-de-test");
    await superDb.insert(walletRegistrations).values({ deviceLibraryId: "iphone-mort", cardId: f.cardId, merchantId: f.merchantId, pushToken: "jeton-refuse" });
    const result = await pushAppleUpdate(f.merchantId, f.cardId, {}, async (tokens) => tokens.map((pushToken) => ({ pushToken, status: 400 })));
    expect(result).toMatchObject({ removed: 1 });
    expect(await superDb.select().from(walletRegistrations).where(eq(walletRegistrations.cardId, f.cardId))).toHaveLength(0);
    vi.unstubAllEnvs();
  });
});

describe("quota Google", () => {
  it("une notification dont l'envoi a échoué rend sa place", async () => {
    for (let i = 0; i < 3; i++) expect(await withMerchant(f.merchantId, (tx) => tryConsumeNotificationQuota(tx, f.cardId))).toBe(true);
    expect(await withMerchant(f.merchantId, (tx) => tryConsumeNotificationQuota(tx, f.cardId))).toBe(false);
    await withMerchant(f.merchantId, (tx) => releaseNotificationQuota(tx, f.cardId));
    expect(await superDb.select().from(notificationQuota).where(eq(notificationQuota.cardId, f.cardId))).toHaveLength(2);
    expect(await withMerchant(f.merchantId, (tx) => tryConsumeNotificationQuota(tx, f.cardId))).toBe(true);
  });
});
