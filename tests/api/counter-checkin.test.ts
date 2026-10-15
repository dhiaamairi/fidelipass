// Étape 3 : QR du comptoir (signé, 30 s, usage unique), demandes de tampon validées ou refusées à
// la tablette, suivi par le client, et envoi des opérations faites hors ligne. Base réelle.
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getCheckinQr } from "@/app/api/v1/counter/checkin-qr/route";
import { POST as confirmRoute } from "@/app/api/v1/counter/requests/[id]/confirm/route";
import { POST as rejectRoute } from "@/app/api/v1/counter/requests/[id]/reject/route";
import { GET as listRequests } from "@/app/api/v1/counter/requests/route";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { POST as syncRoute } from "@/app/api/v1/counter/sync/route";
import { POST as earnRoute } from "@/app/api/v1/counter/transactions/route";
import { GET as checkinStatusRoute } from "@/app/api/v1/public/checkin/[id]/route";
import { POST as checkinRoute } from "@/app/api/v1/public/checkin/route";
import { generateDeviceToken, hashDeviceToken } from "@/lib/auth/device";
import { signCustomerToken } from "@/lib/auth/customer";
import { counterQr, QR_WINDOW_SECONDS, verifyCounterQr } from "@/lib/counter/qr";
import { listAlerts } from "@/lib/dashboard/alerts";
import { checkinRequests, devices, programs, staffSessions, subscriptions, transactions } from "@/lib/db/schema";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { afterMock } = vi.hoisted(() => ({ afterMock: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: afterMock,
}));

setupTestDatabase();

let f: LoyaltyFixture;
let session: string;
let cookie: string;

async function sessionFor(fixture: LoyaltyFixture, pin: string, deviceToken = fixture.deviceToken): Promise<string> {
  const res = await call(login, { method: "POST", headers: counterHeaders(deviceToken, { idempotencyKey: false }), body: { pin } });
  return String(res.body.sessionToken);
}

beforeEach(async () => {
  afterMock.mockClear();
  f = await createLoyaltyFixture({ goal: 10, balance: 3, cooldownMinutes: 0, maxPerDay: 100 });
  session = await sessionFor(f, f.staff.employee.pin);
  cookie = `fp_customer=${await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId })}`;
});

const counterGet = (handler: typeof listRequests, params: Record<string, string> = {}) =>
  call(handler, { headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }), params });
const confirm = (id: string, idempotencyKey = randomUUID(), body: unknown = {}) =>
  call(confirmRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session, idempotencyKey }), params: { id }, body });
const reject = (id: string) => call(rejectRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session }), params: { id } });
const scan = (token: string, customerCookie = cookie) => call(checkinRoute, { method: "POST", headers: { cookie: customerCookie }, body: { token } });
const statusOf = async (id: string) => (await call(checkinStatusRoute, { headers: { cookie }, params: { id } })).body;

async function qrToken(): Promise<string> {
  const res = await counterGet(getCheckinQr);
  expect(res.status).toBe(200);
  return new URL(String(res.body.path), "http://localhost").searchParams.get("t") ?? "";
}

describe("QR du comptoir", () => {
  it("signé, valable pour le créneau en cours et le précédent seulement", () => {
    const now = Date.UTC(2026, 9, 14, 10, 0, 5);
    const qr = counterQr(f.storeId, now);
    expect(verifyCounterQr(qr.token, now)).toEqual({ storeId: f.storeId, slot: qr.slot });
    expect(verifyCounterQr(qr.token, now + QR_WINDOW_SECONDS * 1000)).not.toBeNull(); // scan à cheval
    expect(verifyCounterQr(qr.token, now + 2 * QR_WINDOW_SECONDS * 1000)).toBeNull(); // photo partagée
    expect(verifyCounterQr(qr.token.replace(f.storeId, f.otherStoreId), now)).toBeNull(); // signature liée à la boutique
    expect(verifyCounterQr(`${qr.token.slice(0, -1)}${qr.token.endsWith("A") ? "B" : "A"}`, now)).toBeNull();
    expect(verifyCounterQr("n'importe quoi", now)).toBeNull();
  });

  it("la tablette reçoit le chemin de la page client ; offre Essentiel : refusé", async () => {
    const res = await counterGet(getCheckinQr);
    expect(res.body).toMatchObject({ path: expect.stringMatching(new RegExp(`^/q/${f.slug}\\?t=`)), merchantName: "Comptoir Test" });
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "active" });
    expect((await counterGet(getCheckinQr)).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
  });
});

describe("demande de tampon par le client", () => {
  it("scan → demande à la tablette → validation : tampon méthode counter_qr, suivi côté client", async () => {
    const token = await qrToken();
    const created = await scan(token);
    expect(created.status).toBe(201);
    let requestId = String(created.body.requestId);
    expect((await scan(token)).body).toMatchObject({ requestId }); // rescanner : pas de doublon
    // Deux envois simultanés (page rechargée) : la même demande, jamais « QR déjà servi ».
    await superDb.delete(checkinRequests);
    const twice = await Promise.all([scan(token), scan(token)]);
    expect(twice.map((r) => r.status)).toEqual([201, 201]);
    expect(twice[0]?.body.requestId).toBe(twice[1]?.body.requestId);
    requestId = String(twice[0]?.body.requestId);
    expect(await statusOf(requestId)).toMatchObject({ status: "pending", card: { balance: 3, goal: 10 } });

    const list = await counterGet(listRequests);
    expect(list.body.requests).toEqual([expect.objectContaining({ id: requestId, firstName: "Karim", balance: 3, goal: 10, programType: "stamps" })]);
    expect(JSON.stringify(list.body)).not.toContain("612345678"); // jamais le téléphone

    const key = randomUUID();
    const res = await confirm(requestId, key);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ card: { balance: 4 }, replay: false });
    expect(afterMock).toHaveBeenCalled();
    const [tx] = await superDb.select().from(transactions).where(eq(transactions.idempotencyKey, key));
    expect(tx).toMatchObject({ type: "earn", method: "counter_qr", staffId: f.staff.employee.id, deviceId: f.deviceId, storeId: f.storeId });
    const [request] = await superDb.select().from(checkinRequests).where(eq(checkinRequests.id, requestId));
    expect(request).toMatchObject({ status: "confirmed", resolvedBy: f.staff.employee.id, transactionId: tx?.id });
    expect(await statusOf(requestId)).toMatchObject({ status: "confirmed", delta: 1, card: { balance: 4 } });
    expect((await counterGet(listRequests)).body.requests).toEqual([]);

    // Même clé : même réponse ; autre clé : déjà traitée ; même QR : déjà servi.
    expect((await confirm(requestId, key)).body).toMatchObject({ replay: true, card: { balance: 4 } });
    expect((await confirm(requestId)).body).toMatchObject({ error: { code: "REQUEST_NOT_PENDING" } });
    expect((await scan(token)).body).toMatchObject({ error: { code: "QR_ALREADY_USED" } });
  });

  it("règles du tampon appliquées à la validation : délai actif → refus, la demande reste en attente", async () => {
    await superDb.update(programs).set({ cooldownMinutes: 120 }).where(eq(programs.id, f.programId));
    await call(earnRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session }), body: { cardToken: f.cardToken } });
    const requestId = String((await scan(await qrToken())).body.requestId);
    expect((await confirm(requestId)).body).toMatchObject({ error: { code: "COOLDOWN_ACTIVE" } });
    expect(await statusOf(requestId)).toMatchObject({ status: "pending" });
  });

  it("refus, expiration, QR invalide", async () => {
    const requestId = String((await scan(await qrToken())).body.requestId);
    expect((await reject(requestId)).body).toEqual({ status: "rejected" });
    expect((await reject(requestId)).body).toEqual({ status: "rejected" }); // rejouable
    expect((await confirm(requestId)).body).toMatchObject({ error: { code: "REQUEST_NOT_PENDING" } });
    expect(await statusOf(requestId)).toMatchObject({ status: "rejected" });

    // Une demande non traitée expire après 5 minutes : plus listée, plus validable.
    await superDb.update(checkinRequests).set({ qrSlot: 1 }).where(eq(checkinRequests.id, requestId));
    const second = String((await scan(await qrToken())).body.requestId);
    await superDb.update(checkinRequests).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(checkinRequests.id, second));
    expect((await counterGet(listRequests)).body.requests).toEqual([]);
    expect((await confirm(second)).body).toMatchObject({ error: { code: "REQUEST_EXPIRED" } });
    expect(await statusOf(second)).toMatchObject({ status: "expired" });

    const old = counterQr(f.storeId, Date.now() - 3 * QR_WINDOW_SECONDS * 1000).token;
    expect((await scan(old)).body).toMatchObject({ error: { code: "QR_INVALID" } });
    expect((await scan(await qrToken(), "")).body).toMatchObject({ error: { code: "UNAUTHENTICATED" } }); // pas de carte sur ce téléphone
  });

  it("isolation : QR d'un autre commerce → pas de carte ; tablette d'une autre boutique → demande introuvable", async () => {
    const other = await createLoyaltyFixture();
    const otherCookie = `fp_customer=${await signCustomerToken({ customerId: other.customerId, merchantId: other.merchantId })}`;
    expect((await scan(await qrToken(), otherCookie)).body).toMatchObject({ error: { code: "CARD_NOT_FOUND" } });
    expect(await superDb.select().from(checkinRequests)).toHaveLength(0);

    const requestId = String((await scan(await qrToken())).body.requestId);
    const deviceToken = generateDeviceToken();
    await superDb.insert(devices).values({ merchantId: f.merchantId, storeId: f.otherStoreId, kind: "counter", tokenHash: hashDeviceToken(deviceToken) });
    const otherSession = await sessionFor(f, f.staff.otherStore.pin, deviceToken);
    const res = await call(confirmRoute, { method: "POST", headers: counterHeaders(deviceToken, { session: otherSession }), params: { id: requestId }, body: {} });
    expect(res.body).toMatchObject({ error: { code: "REQUEST_NOT_FOUND" } });
    expect((await call(listRequests, { headers: counterHeaders(deviceToken, { session: otherSession, idempotencyKey: false }) })).body.requests).toEqual([]);
  });

  it("refus en série : alerte du patron", async () => {
    for (let slot = 0; slot < 5; slot++) {
      await superDb.insert(checkinRequests).values({ merchantId: f.merchantId, storeId: f.storeId, cardId: f.cardId, method: "counter_qr", qrSlot: slot, status: "rejected", resolvedAt: new Date() });
    }
    const { alerts } = await listAlerts(f.merchantId);
    expect(alerts).toEqual([expect.objectContaining({ kind: "checkin_rejects", count: 5 })]);
  });
});

describe("opérations faites hors ligne", () => {
  const sync = (operations: unknown[], staffSession = session) =>
    call(syncRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session: staffSession, idempotencyKey: false }), body: { operations } });

  it("chaque opération une fois : acceptée, déjà connue (la première tentative avait abouti), ou refusée par les règles", async () => {
    const reached = randomUUID();
    // La réponse s'était perdue : la tablette l'a mise en file avec la même clé.
    await call(earnRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session, idempotencyKey: reached }), body: { cardToken: f.cardToken } });
    const fresh = randomUUID();
    const res = await sync([
      { idempotencyKey: reached, cardToken: f.cardToken, method: "scan" },
      { idempotencyKey: fresh, cardToken: f.cardToken, method: "scan" },
      { idempotencyKey: randomUUID(), cardToken: "inconnu-inconnu-inconnu", method: "scan" },
    ]);
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([
      expect.objectContaining({ idempotencyKey: reached, status: "duplicate" }),
      expect.objectContaining({ idempotencyKey: fresh, status: "accepted", card: expect.objectContaining({ balance: 5 }) }),
      expect.objectContaining({ status: "rejected", code: "CARD_NOT_FOUND" }),
    ]);
    expect(await superDb.select().from(transactions).where(eq(transactions.type, "earn"))).toHaveLength(2);
    // Renvoyer le même lot (réseau coupé pendant la réponse) ne double rien.
    expect((await sync([{ idempotencyKey: fresh, cardToken: f.cardToken, method: "scan" }])).body.results).toEqual([expect.objectContaining({ status: "duplicate" })]);
    const [row] = await superDb.select().from(transactions).where(eq(transactions.idempotencyKey, fresh));
    expect(row).toMatchObject({ staffId: f.staff.employee.id, deviceId: f.deviceId });
  });

  it("le serveur revérifie les règles : délai entre deux tampons", async () => {
    await superDb.update(programs).set({ cooldownMinutes: 60 }).where(eq(programs.id, f.programId));
    const res = await sync([
      { idempotencyKey: randomUUID(), cardToken: f.cardToken, method: "scan" },
      { idempotencyKey: randomUUID(), cardToken: f.cardToken, method: "scan" },
    ]);
    expect((res.body.results as { status: string; code?: string }[]).map((r) => r.code ?? r.status)).toEqual(["accepted", "COOLDOWN_ACTIVE"]);
  });

  it("50 opérations au plus ; session de l'employé expirée : refus (jamais attribuées à un autre)", async () => {
    const op = () => ({ idempotencyKey: randomUUID(), cardToken: f.cardToken, method: "scan" });
    expect((await sync(Array.from({ length: 51 }, op))).status).toBe(400);
    await superDb.update(staffSessions).set({ expiresAt: sql`now() - interval '1 minute'` });
    expect((await sync([op()])).body).toMatchObject({ error: { code: "STAFF_SESSION_EXPIRED" } });
  });
});
