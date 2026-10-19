// NFC depuis le navigateur : présentoir NFC (autocollant au comptoir, jeton fixe signé, demande de
// tampon validée à la tablette), carte NFC lue par la tablette (méthode « nfc »). Base réelle.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as confirmRoute } from "@/app/api/v1/counter/requests/[id]/confirm/route";
import { GET as listRequests } from "@/app/api/v1/counter/requests/route";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { POST as syncRoute } from "@/app/api/v1/counter/sync/route";
import { POST as earnRoute } from "@/app/api/v1/counter/transactions/route";
import { POST as createStandRoute } from "@/app/api/v1/dashboard/devices/nfc-stands/route";
import { GET as listDevicesRoute, PATCH as patchDevice } from "@/app/api/v1/dashboard/devices/route";
import { GET as getCard } from "@/app/api/v1/public/cards/[id]/route";
import { GET as checkinStatusRoute } from "@/app/api/v1/public/checkin/[id]/route";
import { POST as checkinRoute } from "@/app/api/v1/public/checkin/route";
import { signCustomerToken } from "@/lib/auth/customer";
import { nfcStandPath, nfcStandToken, verifyNfcStandToken } from "@/lib/counter/nfc";
import { counterQr } from "@/lib/counter/qr";
import { auditLogs, checkinRequests, devices, merchants, subscriptions, transactions } from "@/lib/db/schema";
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

async function createStand(storeId = f.storeId): Promise<{ id: string; token: string }> {
  const res = await call(createStandRoute, { method: "POST", body: { storeId } });
  expect(res.status).toBe(201);
  const path = String(res.body.path);
  expect(path).toMatch(new RegExp(`^/q/${f.slug}\\?n=`));
  return { id: String(res.body.id), token: new URL(path, "http://localhost").searchParams.get("n") ?? "" };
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

describe("présentoir NFC : création par le patron", () => {
  it("appareil nfc_stand de la boutique, lien remontré dans la liste, désactivable ; journal d'audit", async () => {
    const stand = await createStand();
    const [row] = await superDb.select().from(devices).where(eq(devices.id, stand.id));
    expect(row).toMatchObject({ kind: "nfc_stand", storeId: f.storeId, tokenHash: null, merchantId: f.merchantId });
    const audit = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "device.nfc_stand"));
    expect(audit).toEqual([expect.objectContaining({ target: `device:${stand.id}` })]);

    const listed = (await call(listDevicesRoute)).body as unknown as { id: string; kind: string; nfcPath: string | null }[];
    expect(listed.find((d) => d.id === stand.id)?.nfcPath).toBe(nfcStandPath(f.slug, stand.id));
    expect(listed.find((d) => d.id === f.deviceId)?.nfcPath).toBeNull(); // une tablette n'a pas de lien

    expect((await call(patchDevice, { method: "PATCH", body: { id: stand.id, revoked: true } })).status).toBe(200);
    const after = (await call(listDevicesRoute)).body as unknown as { id: string; nfcPath: string | null }[];
    expect(after.find((d) => d.id === stand.id)?.nfcPath).toBeNull();
  });

  it("boutique d'un autre commerce refusée ; offre Essentiel : réservé à l'offre Pro", async () => {
    const other = await createLoyaltyFixture();
    expect((await call(createStandRoute, { method: "POST", body: { storeId: other.storeId } })).body).toMatchObject({ error: { code: "INVALID_INPUT" } });
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "active" });
    expect((await call(createStandRoute, { method: "POST", body: { storeId: f.storeId } })).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
    expect(await superDb.select().from(devices).where(eq(devices.kind, "nfc_stand"))).toHaveLength(0);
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

  it("présentoir de l'autre boutique : la demande va à sa tablette, pas à celle-ci", async () => {
    const stand = await createStand(f.otherStoreId);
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
