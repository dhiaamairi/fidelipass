// NFC depuis le navigateur : présentoir NFC (autocollant au comptoir, jeton fixe signé, créé et écrit
// depuis la fenêtre QR / NFC de la tablette, demande de tampon validée à la tablette), carte NFC lue
// par la tablette (méthode « nfc »). Base réelle.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getCheckinQr } from "@/app/api/v1/counter/checkin-qr/route";
import { POST as confirmRoute } from "@/app/api/v1/counter/requests/[id]/confirm/route";
import { GET as listRequests } from "@/app/api/v1/counter/requests/route";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { POST as syncRoute } from "@/app/api/v1/counter/sync/route";
import { GET as getStandRoute, POST as ensureStandRoute } from "@/app/api/v1/counter/nfc-stand/route";
import { POST as earnRoute } from "@/app/api/v1/counter/transactions/route";
import { GET as listDevicesRoute, PATCH as patchDevice } from "@/app/api/v1/dashboard/devices/route";
import { GET as getCard } from "@/app/api/v1/public/cards/[id]/route";
import { GET as checkinStatusRoute } from "@/app/api/v1/public/checkin/[id]/route";
import { POST as checkinRoute } from "@/app/api/v1/public/checkin/route";
import { POST as enrollRoute } from "@/app/api/v1/public/enroll/route";
import { signCustomerToken } from "@/lib/auth/customer";
import { nfcStandPath, nfcStandToken, verifyNfcStandToken } from "@/lib/counter/nfc";
import { counterQr } from "@/lib/counter/qr";
import { auditLogs, cards, checkinRequests, devices, merchants, subscriptions, transactions } from "@/lib/db/schema";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { owner, afterMock } = vi.hoisted(() => ({
  owner: { user: null as { id: string; email: string | null } | null },
  afterMock: vi.fn(),
}));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  resolveOwnerSession: async () => ({ user: owner.user, setCookies: [] }),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: afterMock,
}));

setupTestDatabase();
afterEach(() => vi.unstubAllEnvs());

let f: LoyaltyFixture;
let session: string;
let cookie: string;

beforeEach(async () => {
  afterMock.mockClear();
  f = await createLoyaltyFixture({ goal: 10, balance: 3, cooldownMinutes: 0, maxPerDay: 100 });
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
  const res = await call(login, { method: "POST", headers: counterHeaders(f.deviceToken, { idempotencyKey: false }), body: { pin: f.staff.employee.pin } });
  session = String(res.body.sessionToken);
  cookie = `fp_customer=${await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId })}`;
});

const standRequest = (handler: typeof getStandRoute, method = "GET", staffSession: string | undefined = session, deviceToken = f.deviceToken) =>
  call(handler, { method, headers: counterHeaders(deviceToken, { session: staffSession, idempotencyKey: method === "GET" ? false : undefined }) });

// Présentoir créé par la tablette de la boutique principale (fenêtre QR / NFC).
async function createStand(): Promise<{ id: string; token: string }> {
  const res = await standRequest(ensureStandRoute, "POST");
  expect(res.status).toBe(201);
  const path = String(res.body.path);
  expect(path).toMatch(new RegExp(`^/q/${f.slug}\\?n=`));
  const token = new URL(path, "http://localhost").searchParams.get("n") ?? "";
  return { id: verifyNfcStandToken(token) ?? "", token };
}

async function insertStand(storeId: string): Promise<{ id: string; token: string }> {
  const [row] = await superDb.insert(devices).values({ merchantId: f.merchantId, storeId, kind: "nfc_stand" }).returning({ id: devices.id });
  return { id: row!.id, token: nfcStandToken(row!.id) };
}

const tap = (token: string, customerCookie = cookie) => call(checkinRoute, { method: "POST", headers: { cookie: customerCookie }, body: { nfc: token } });
const confirm = (id: string, idempotencyKey = randomUUID()) =>
  call(confirmRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session, idempotencyKey }), params: { id }, body: {} });

describe("jeton du présentoir", () => {
  it("signé, lié au présentoir, assez court pour un NTAG213", () => {
    const id = randomUUID();
    const token = nfcStandToken(id);
    expect(token).toHaveLength(45);
    expect(verifyNfcStandToken(token)).toBe(id);
    expect(verifyNfcStandToken(nfcStandToken(randomUUID()).split(".")[0] + "." + token.split(".")[1])).toBeNull(); // signature d'un autre
    expect(verifyNfcStandToken(`${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`)).toBeNull();
    expect(verifyNfcStandToken(`${token}.x`)).toBeNull();
    expect(verifyNfcStandToken("n'importe quoi")).toBeNull();
    expect(nfcStandPath("barbier-demo", id)).toBe(`/q/barbier-demo?n=${token}`);
  });
});

describe("présentoir NFC : depuis la fenêtre QR / NFC de la tablette", () => {
  it("aucun : null ; créé par la tablette, rejouable, un seul par boutique ; listé et désactivable au tableau de bord", async () => {
    expect((await standRequest(getStandRoute)).body).toEqual({ path: null, url: null });
    const stand = await createStand();
    expect((await createStand()).token).toBe(stand.token); // rejoué : le même présentoir
    expect((await standRequest(getStandRoute)).body).toEqual({ path: nfcStandPath(f.slug, stand.id), url: null }); // sans APP_URL : adresse de la tablette
    const rows = await superDb.select().from(devices).where(eq(devices.kind, "nfc_stand"));
    expect(rows).toEqual([expect.objectContaining({ id: stand.id, storeId: f.storeId, tokenHash: null, merchantId: f.merchantId })]);
    const audit = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "device.nfc_stand"));
    expect(audit).toEqual([expect.objectContaining({ actor: `staff:${f.staff.employee.id}`, target: `device:${stand.id}` })]);

    const listed = (await call(listDevicesRoute)).body as unknown as { id: string; kind: string }[];
    expect(listed.find((d) => d.id === stand.id)?.kind).toBe("nfc_stand");
    expect((await call(patchDevice, { method: "PATCH", body: { id: stand.id, revoked: true } })).status).toBe(200);
    // Désactivé (autocollant perdu) : la tablette propose d'en écrire un nouveau, avec un autre lien.
    expect((await standRequest(getStandRoute)).body).toEqual({ path: null, url: null });
    expect((await createStand()).token).not.toBe(stand.token);
  });

  it("autocollant et QR : toujours l'adresse du site officiel (APP_URL), jamais celle de la page de la tablette", async () => {
    vi.stubEnv("APP_URL", "https://fidelipass.vercel.app/"); // barre finale tolérée
    const created = await standRequest(ensureStandRoute, "POST");
    const path = String(created.body.path);
    expect(created.body.url).toBe(`https://fidelipass.vercel.app${path}`);
    expect((await standRequest(getStandRoute)).body).toEqual({ path, url: `https://fidelipass.vercel.app${path}` });
    const qr = await call(getCheckinQr, { headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }) });
    expect(qr.body.url).toBe(`https://fidelipass.vercel.app${String(qr.body.path)}`);
  });

  it("deux tablettes de la boutique en même temps : un seul présentoir", async () => {
    const both = await Promise.all([standRequest(ensureStandRoute, "POST"), standRequest(ensureStandRoute, "POST")]);
    expect(both.map((r) => r.status)).toEqual([201, 201]);
    expect(both[0]?.body.path).toBe(both[1]?.body.path);
    expect(await superDb.select().from(devices).where(eq(devices.kind, "nfc_stand"))).toHaveLength(1);
  });

  it("chaque tablette ne voit que le présentoir de sa boutique ; employé requis ; offre Essentiel refusée", async () => {
    await insertStand(f.otherStoreId);
    expect((await standRequest(getStandRoute)).body).toEqual({ path: null, url: null });
    expect((await standRequest(ensureStandRoute, "POST", "")).body).toMatchObject({ error: { code: "STAFF_SESSION_EXPIRED" } });
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "active" });
    expect((await standRequest(getStandRoute)).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
    expect((await standRequest(ensureStandRoute, "POST")).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
    expect(await superDb.select().from(devices).where(eq(devices.storeId, f.storeId))).toEqual([expect.objectContaining({ kind: "counter" })]);
  });
});

describe("présentoir NFC : demande de tampon du client", () => {
  it("contact → demande à la tablette de la boutique → validation : tampon méthode nfc", async () => {
    const stand = await createStand();
    const created = await tap(stand.token);
    expect(created.status).toBe(201);
    const requestId = String(created.body.requestId);
    expect((await tap(stand.token)).body).toMatchObject({ requestId }); // second contact : même demande

    const [request] = await superDb.select().from(checkinRequests).where(eq(checkinRequests.id, requestId));
    expect(request).toMatchObject({ method: "nfc", storeId: f.storeId, cardId: f.cardId, status: "pending" });
    const [standRow] = await superDb.select().from(devices).where(eq(devices.id, stand.id));
    expect(standRow?.lastSeenAt).not.toBeNull(); // « dernière activité » du présentoir

    const list = await call(listRequests, { headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }) });
    expect(list.body.requests).toEqual([expect.objectContaining({ id: requestId, firstName: "Karim" })]);

    const key = randomUUID();
    expect((await confirm(requestId, key)).body).toMatchObject({ card: { balance: 4 }, replay: false });
    const [tx] = await superDb.select().from(transactions).where(eq(transactions.idempotencyKey, key));
    expect(tx).toMatchObject({ type: "earn", method: "nfc", staffId: f.staff.employee.id, storeId: f.storeId });
    expect((await call(checkinStatusRoute, { headers: { cookie }, params: { id: requestId } })).body).toMatchObject({ status: "confirmed", delta: 1 });

    // Nouveau contact dans les mêmes 30 s, demande déjà traitée : réessayer au créneau suivant.
    expect((await tap(stand.token)).body).toMatchObject({ error: { code: "CHECKIN_TOO_SOON" } });
  });

  it("sans carte : inscription sur la page du présentoir, puis la demande part sans nouveau contact", async () => {
    const stand = await createStand();
    expect((await tap(stand.token, "")).body).toMatchObject({ error: { code: "UNAUTHENTICATED" } }); // la page affiche l'inscription
    const enrolled = await call(enrollRoute, {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.30" },
      body: { slug: f.slug, firstName: "Inès", phone: "06 98 76 54 32" },
    });
    expect(enrolled.body).toMatchObject({ status: "created" });
    const cardId = String(enrolled.body.cardId);
    const newCookie = (enrolled.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

    const created = await tap(stand.token, newCookie); // même jeton fixe : toujours valable après l'inscription
    expect(created.status).toBe(201);
    const requestId = String(created.body.requestId);
    const [request] = await superDb.select().from(checkinRequests).where(eq(checkinRequests.id, requestId));
    expect(request).toMatchObject({ method: "nfc", cardId, storeId: f.storeId, status: "pending" });
    const list = await call(listRequests, { headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }) });
    expect(list.body.requests).toEqual([expect.objectContaining({ id: requestId, firstName: "Inès" })]);

    const [card] = await superDb.select({ balance: cards.balance }).from(cards).where(eq(cards.id, cardId));
    expect((await confirm(requestId)).body).toMatchObject({ card: { balance: (card?.balance ?? 0) + 1 } });
  });

  it("présentoir de l'autre boutique : la demande va à sa tablette, pas à celle-ci", async () => {
    const stand = await insertStand(f.otherStoreId);
    const requestId = String((await tap(stand.token)).body.requestId);
    const [request] = await superDb.select().from(checkinRequests).where(eq(checkinRequests.id, requestId));
    expect(request?.storeId).toBe(f.otherStoreId);
    expect((await call(listRequests, { headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }) })).body.requests).toEqual([]);
  });

  it("refus : jeton faux, présentoir désactivé, appareil qui n'est pas un présentoir, présentoir d'un autre commerce, sans carte", async () => {
    const stand = await createStand();
    expect((await tap(`${stand.token.slice(0, -2)}xx`)).body).toMatchObject({ error: { code: "NFC_TAG_INVALID" } });
    expect((await tap(nfcStandToken(f.deviceId))).body).toMatchObject({ error: { code: "NFC_TAG_INVALID" } }); // tablette signée comme présentoir

    const other = await createLoyaltyFixture();
    const otherCookie = `fp_customer=${await signCustomerToken({ customerId: other.customerId, merchantId: other.merchantId })}`;
    expect((await tap(stand.token, otherCookie)).body).toMatchObject({ error: { code: "CARD_NOT_FOUND" } }); // la page propose l'inscription
    expect((await tap(stand.token, "")).body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });

    await call(patchDevice, { method: "PATCH", body: { id: stand.id, revoked: true } });
    expect((await tap(stand.token)).body).toMatchObject({ error: { code: "NFC_TAG_INVALID" } });
    expect(await superDb.select().from(checkinRequests)).toHaveLength(0);
  });

  it("corps de requête : QR (token) ou présentoir (nfc), jamais les deux ; offre Essentiel refusée", async () => {
    const stand = await createStand();
    const both = await call(checkinRoute, { method: "POST", headers: { cookie }, body: { token: counterQr(f.storeId).token, nfc: stand.token } });
    expect(both.body).toMatchObject({ error: { code: "INVALID_INPUT" } });
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "active" });
    expect((await tap(stand.token)).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
  });

  it("carte web : le bouton NFC n'apparaît qu'avec un présentoir actif et l'offre Pro", async () => {
    const card = async () => (await call(getCard, { headers: { cookie }, params: { id: f.cardId } })).body;
    expect(await card()).toMatchObject({ nfcStand: false });
    const stand = await createStand();
    expect(await card()).toMatchObject({ nfcStand: true });
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "active" });
    expect(await card()).toMatchObject({ nfcStand: false });
    await superDb.delete(subscriptions);
    await call(patchDevice, { method: "PATCH", body: { id: stand.id, revoked: true } });
    expect(await card()).toMatchObject({ nfcStand: false });
  });
});

describe("carte NFC lue par la tablette", () => {
  it("tampon méthode nfc, en direct comme hors ligne", async () => {
    const key = randomUUID();
    const res = await call(earnRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session, idempotencyKey: key }), body: { cardToken: `fp:${f.cardToken}`, method: "nfc" } });
    expect(res.status).toBe(201);
    const [tx] = await superDb.select().from(transactions).where(eq(transactions.idempotencyKey, key));
    expect(tx?.method).toBe("nfc");

    const offline = randomUUID();
    const sync = await call(syncRoute, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }),
      body: { operations: [{ idempotencyKey: offline, cardToken: f.cardToken, method: "nfc" }] },
    });
    expect(sync.body.results).toEqual([expect.objectContaining({ status: "accepted" })]);
    const [queued] = await superDb.select().from(transactions).where(eq(transactions.idempotencyKey, offline));
    expect(queued?.method).toBe("nfc");
  });
});
