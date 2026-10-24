// Carte web sans Wallet : installation sur l'écran d'accueil (manifeste, jeton de reprise) et
// notifications web (abonnement, envoi, nettoyage). Le service de notifications est simulé.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as manifest } from "@/app/api/v1/public/cards/[id]/manifest/route";
import { POST as subscribe } from "@/app/api/v1/public/cards/[id]/push/route";
import { POST as unsubscribe } from "@/app/api/v1/public/cards/[id]/push/unsubscribe/route";
import { POST as resume } from "@/app/api/v1/public/cards/[id]/resume/route";
import { POST as resumeLink } from "@/app/api/v1/public/cards/[id]/resume-link/route";
import { GET as getCard } from "@/app/api/v1/public/cards/[id]/route";
import { signCardResumeToken } from "@/lib/auth/card-link";
import { signCustomerToken, verifyCustomerToken } from "@/lib/auth/customer";
import { DEFAULT_DESIGN } from "@/lib/card-design/schema";
import { campaigns, cards, pushSubscriptions } from "@/lib/db/schema";
import { sendCardNotifications, type WebPushSend } from "@/lib/notify/web-push";
import { outboxHandlers } from "@/lib/outbox/handlers";
import { eraseCustomer } from "@/lib/privacy/erase";
import { deliverCampaignBatch } from "@/lib/wallet/campaigns";
import { walletLogoPath } from "@/lib/wallet/logo-url";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call, type ApiResponse } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }));
vi.mock("web-push", async (importOriginal) => {
  const actual = await importOriginal<typeof import("web-push")>();
  return { ...actual, default: { ...actual, sendNotification } };
});

setupTestDatabase();

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc-123";
const KEYS = { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" };

let f: LoyaltyFixture;
let cookie: string;

beforeEach(async () => {
  sendNotification.mockReset();
  sendNotification.mockResolvedValue({ statusCode: 201, body: "", headers: {} });
  vi.spyOn(console, "error").mockImplementation(() => {});
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100 });
  cookie = `fp_customer=${await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId })}`;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function enablePush() {
  vi.stubEnv("VAPID_PUBLIC_KEY", "BPublicKeyForTestsOnly");
  vi.stubEnv("VAPID_PRIVATE_KEY", "private-key-for-tests-only");
  vi.stubEnv("VAPID_SUBJECT", "mailto:test@example.com");
}

const subscribeWith = (body: Record<string, unknown>, headers: Record<string, string> = { cookie }, id = f.cardId): Promise<ApiResponse> =>
  call(subscribe, { method: "POST", headers, params: { id }, body: { endpoint: ENDPOINT, keys: KEYS, ...body } });

const storedSubscriptions = () => superDb.select().from(pushSubscriptions);

describe("abonnement aux notifications web", () => {
  it("cookie obligatoire, notifications non branchées → 503, puis enregistré et rejouable", async () => {
    expect((await subscribeWith({}, {})).status).toBe(401);
    const off = await subscribeWith({});
    expect(off.status).toBe(503);
    expect(off.body).toMatchObject({ error: { code: "PUSH_UNAVAILABLE" } });

    enablePush();
    expect((await subscribeWith({ expirationTime: null })).status).toBe(200);
    // Même navigateur, nouvelles clés : une seule ligne, clés à jour.
    expect((await subscribeWith({ keys: { ...KEYS, auth: "bm91dmVhdS1zZWNyZXQ" } })).status).toBe(200);
    const rows = await storedSubscriptions();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ merchantId: f.merchantId, cardId: f.cardId, endpoint: ENDPOINT, auth: "bm91dmVhdS1zZWNyZXQ" });
  });

  it("seulement vers un vrai service de notifications, et pour sa propre carte active", async () => {
    enablePush();
    for (const endpoint of ["https://evil.example/push", "http://fcm.googleapis.com/fcm/send/x", "https://fcm.googleapis.com:8443/x", "pas une adresse"]) {
      const res = await subscribeWith({ endpoint });
      expect(res.status, endpoint).toBe(400);
      expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT" } });
    }
    for (const endpoint of ["https://web.push.apple.com/abc", "https://updates.push.services.mozilla.com/wpush/v2/abc", "https://wns2-par02p.notify.windows.com/w/?token=abc"]) {
      expect((await subscribeWith({ endpoint })).status, endpoint).toBe(200);
    }
    expect((await subscribeWith({}, { cookie }, "00000000-0000-4000-8000-000000000000")).status).toBe(404);
    await superDb.update(cards).set({ status: "expired" }).where(eq(cards.id, f.cardId));
    expect((await subscribeWith({})).status).toBe(404);
  });

  it("« Couper » oublie l'abonnement de ce navigateur", async () => {
    enablePush();
    await subscribeWith({});
    const res = await call(unsubscribe, { method: "POST", headers: { cookie }, params: { id: f.cardId }, body: { endpoint: ENDPOINT } });
    expect(res.status).toBe(200);
    expect(await storedSubscriptions()).toHaveLength(0);
  });

  it("la carte web reçoit la clé publique seulement quand les notifications sont branchées", async () => {
    expect((await call(getCard, { headers: { cookie }, params: { id: f.cardId } })).body).toMatchObject({ push: null });
    enablePush();
    expect((await call(getCard, { headers: { cookie }, params: { id: f.cardId } })).body).toMatchObject({ push: { publicKey: "BPublicKeyForTestsOnly" } });
  });

  it("suppression des données : les abonnements partent avec", async () => {
    enablePush();
    await subscribeWith({});
    await eraseCustomer(f.merchantId, f.customerId, `customer:${f.customerId}`);
    expect(await storedSubscriptions()).toHaveLength(0);
  });
});

describe("carte installée sur l'écran d'accueil", () => {
  it("manifeste : nom et couleurs du commerce, ouverture avec le jeton de reprise après le #", async () => {
    expect((await call(manifest, { params: { id: f.cardId } })).status).toBe(401);
    const res = await call(manifest, { headers: { cookie }, params: { id: f.cardId } });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/manifest+json");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.body).toMatchObject({ id: `/c/${f.cardId}`, name: "Comptoir Test", display: "standalone", scope: `/c/${f.cardId}` });
    expect(res.body.start_url).toMatch(new RegExp(`^/c/${f.cardId}#k=`));
    // Icône : le logo du programme, ou l'initiale du commerce s'il n'en a pas envoyé.
    const icon = { src: walletLogoPath(f.slug, DEFAULT_DESIGN, "Comptoir Test"), sizes: "660x660", type: "image/png" };
    expect(res.body.icons).toEqual([
      { ...icon, purpose: "any" },
      { ...icon, purpose: "maskable" },
    ]);
  });

  it("le jeton de reprise redonne le cookie, pour cette carte seulement et tant qu'elle est active", async () => {
    const link = await call(resumeLink, { method: "POST", headers: { cookie }, params: { id: f.cardId } });
    expect(link.status).toBe(200);
    const token = link.body.token as string;

    const res = await call(resume, { method: "POST", params: { id: f.cardId }, body: { token } });
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("HttpOnly");
    const session = await verifyCustomerToken(setCookie.split(";")[0]?.split("=")[1] ?? "");
    expect(session).toEqual({ customerId: f.customerId, merchantId: f.merchantId });

    // Autre carte, cookie client à la place du jeton, carte supprimée : refusés.
    expect((await call(resume, { method: "POST", params: { id: "00000000-0000-4000-8000-000000000000" }, body: { token } })).status).toBe(401);
    const customerToken = await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId });
    expect((await call(resume, { method: "POST", params: { id: f.cardId }, body: { token: customerToken } })).status).toBe(401);
    await eraseCustomer(f.merchantId, f.customerId, "system");
    expect((await call(resume, { method: "POST", params: { id: f.cardId }, body: { token } })).status).toBe(401);
  });

  it("un jeton signé pour un autre commerce ne donne rien", async () => {
    const token = await signCardResumeToken({ customerId: f.customerId, merchantId: "00000000-0000-4000-8000-000000000000", cardId: f.cardId });
    expect((await call(resume, { method: "POST", params: { id: f.cardId }, body: { token } })).status).toBe(401);
  });
});

describe("envoi des notifications web", () => {
  beforeEach(async () => {
    enablePush();
    await superDb.insert(pushSubscriptions).values({ merchantId: f.merchantId, cardId: f.cardId, endpoint: ENDPOINT, ...KEYS });
  });

  it("récompense débloquée : notification au nom du commerce, regroupée, qui ouvre la carte", async () => {
    await superDb.update(cards).set({ balance: 10 }).where(eq(cards.id, f.cardId));
    await outboxHandlers["wallet.update"].run({ cardId: f.cardId, reason: "reward" }, { merchantId: f.merchantId, eventId: 1 });
    expect(sendNotification).toHaveBeenCalledOnce();
    const [target, payload, options] = sendNotification.mock.calls[0] as [{ endpoint: string }, string, { topic: string; TTL: number }];
    expect(target.endpoint).toBe(ENDPOINT);
    expect(JSON.parse(payload)).toMatchObject({ title: "Comptoir Test", tag: "reward", url: `/c/${f.cardId}` });
    expect(JSON.parse(payload).body).toContain("Coupe offerte");
    expect(options).toMatchObject({ topic: "reward", TTL: 86_400 });
  });

  it("un simple tampon ne notifie pas ; sans clés VAPID, rien ne part", async () => {
    await outboxHandlers["wallet.update"].run({ cardId: f.cardId, reason: "earn" }, { merchantId: f.merchantId, eventId: 2 });
    vi.unstubAllEnvs();
    await superDb.update(cards).set({ balance: 10 }).where(eq(cards.id, f.cardId));
    await outboxHandlers["wallet.update"].run({ cardId: f.cardId, reason: "reward" }, { merchantId: f.merchantId, eventId: 3 });
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("abonnement expiré (410) supprimé ; autre échec journalisé, jamais d'exception", async () => {
    const send: WebPushSend = vi.fn().mockResolvedValueOnce(410).mockResolvedValueOnce(500);
    const notification = { header: "Presque là !", body: "Plus qu'un tampon", tag: "near_reward" };
    expect(await sendCardNotifications(f.merchantId, [{ cardId: f.cardId, notification }], send)).toEqual({ sent: 0, removed: 1, failed: 0 });
    expect(await storedSubscriptions()).toHaveLength(0);

    await superDb.insert(pushSubscriptions).values({ merchantId: f.merchantId, cardId: f.cardId, endpoint: ENDPOINT, ...KEYS });
    expect(await sendCardNotifications(f.merchantId, [{ cardId: f.cardId, notification }], send)).toEqual({ sent: 0, removed: 0, failed: 1 });
    const crashing: WebPushSend = vi.fn().mockRejectedValue(new Error("réseau coupé"));
    expect(await sendCardNotifications(f.merchantId, [{ cardId: f.cardId, notification }], crashing)).toEqual({ sent: 0, removed: 0, failed: 1 });
    expect(await storedSubscriptions()).toHaveLength(1);
  });

  it("campagne : une notification par carte ; le lot reporté pour Google ne la renvoie pas", async () => {
    const [campaign] = await superDb
      .insert(campaigns)
      .values({ merchantId: f.merchantId, kind: "broadcast", segment: "all", header: "Double tampon", body: "Ce week-end, chaque passage compte double." })
      .returning({ id: campaigns.id });
    const send: WebPushSend = vi.fn().mockResolvedValue(201);
    await deliverCampaignBatch(f.merchantId, campaign?.id ?? "", [f.cardId], undefined, { send });
    expect(send).toHaveBeenCalledOnce();
    const payload = JSON.parse(vi.mocked(send).mock.calls[0]?.[1] ?? "{}") as { body: string; tag: string };
    expect(payload).toMatchObject({ tag: `campaign-${campaign?.id}` });
    expect(payload.body).toBe("Double tampon\nCe week-end, chaque passage compte double.");

    await deliverCampaignBatch(f.merchantId, campaign?.id ?? "", [f.cardId], undefined, { send, walletOnly: true });
    expect(send).toHaveBeenCalledOnce();
  });
});
