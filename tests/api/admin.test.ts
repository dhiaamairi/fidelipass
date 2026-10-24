// Espace administrateur de la plateforme : accès réservé à ADMIN_EMAILS, chiffres sans données de
// clients, essais, blocage d'un commerce (comptoir intact), relance d'un événement de l'outbox.
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as retryRoute } from "@/app/api/v1/admin/outbox/retry/route";
import { PATCH as patchMerchant } from "@/app/api/v1/admin/merchants/route";
import { GET as overview } from "@/app/api/v1/admin/overview/route";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { POST as counterEarn } from "@/app/api/v1/counter/transactions/route";
import { GET as getAccount } from "@/app/api/v1/dashboard/account/route";
import { PATCH as patchProgram } from "@/app/api/v1/dashboard/program/route";
import { campaignsAllowed } from "@/lib/billing/subscription";
import { auditLogs, merchants, outboxEvents, subscriptions } from "@/lib/db/schema";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const ADMIN = { id: "6c1f5a8e-2b9d-4c43-9f0e-5d6a7b8c9d0e", email: "Admin@FideliPass.test" };
const { owner } = vi.hoisted(() => ({ owner: { user: null as { id: string; email: string | null } | null } }));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  resolveOwnerSession: async () => ({ user: owner.user, setCookies: [] }),
}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));

setupTestDatabase();

let f: LoyaltyFixture;
let merchantOwner: { id: string; email: string | null };

beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAILS", "autre@exemple.fr, admin@fidelipass.test");
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100 });
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
  merchantOwner = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
  owner.user = ADMIN;
});
afterEach(() => vi.unstubAllEnvs());

describe("accès", () => {
  it("sans session : 401 ; commerçant ou adresse hors liste : 403 ; sans ADMIN_EMAILS : personne", async () => {
    owner.user = null;
    expect((await call(overview)).status).toBe(401);
    owner.user = merchantOwner;
    expect((await call(overview)).body).toMatchObject({ error: { code: "FORBIDDEN" } });
    owner.user = ADMIN;
    expect((await call(overview)).status).toBe(200); // casse et espaces ignorés
    vi.stubEnv("ADMIN_EMAILS", "");
    expect((await call(overview)).status).toBe(403);
  });
});

describe("vue d'ensemble", () => {
  it("commerces avec leurs chiffres, totaux, services ; aucune donnée de client", async () => {
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "pro", interval: "year", status: "active" });
    const res = await call(overview);
    const body = res.body as { totals: { paying: number; mrr: number }; merchants: { id: string; customers: number }[]; integrations: object };
    expect(body.totals.paying).toBeGreaterThanOrEqual(1);
    expect(body.totals.mrr).toBeGreaterThanOrEqual(39); // Pro annuel : 468 / 12
    expect(body.merchants.find((m) => m.id === f.merchantId)).toMatchObject({ customers: 1, status: "active" });
    expect(body.integrations).toHaveProperty("payments");
    const json = JSON.stringify(res.body);
    expect(json).not.toContain("Karim"); // prénom du client de la fixture
    expect(json).not.toContain("612345678"); // son téléphone
  });
});

describe("actions sur un commerce", () => {
  it("fin d'essai choisie, inscrite au journal du commerce", async () => {
    const end = new Date(Date.now() + 60 * 86_400_000);
    expect((await call(patchMerchant, { method: "PATCH", body: { id: f.merchantId, trialEndsAt: end.toISOString() } })).status).toBe(200);
    const [row] = await superDb.select({ trialEndsAt: merchants.trialEndsAt }).from(merchants).where(eq(merchants.id, f.merchantId));
    expect(row?.trialEndsAt.getTime()).toBe(end.getTime());
    const [log] = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "admin.trial"));
    expect(log).toMatchObject({ merchantId: f.merchantId, actor: `admin:${ADMIN.id}` });
  });

  it("bloqué : tableau de bord en lecture seule (403 ACCOUNT_SUSPENDED), relances arrêtées, comptoir intact ; débloqué : tout revient", async () => {
    await call(patchMerchant, { method: "PATCH", body: { id: f.merchantId, suspended: true } });
    owner.user = merchantOwner;
    expect((await call(getAccount)).body).toMatchObject({ suspended: true });
    expect((await call(patchProgram, { method: "PATCH", body: { goal: 8 } })).body).toMatchObject({ error: { code: "ACCOUNT_SUSPENDED" } });
    expect(await campaignsAllowed(f.merchantId)).toBe(false);
    const session = await call(login, { method: "POST", headers: counterHeaders(f.deviceToken, { idempotencyKey: false }), body: { pin: f.staff.employee.pin } });
    const earned = await call(counterEarn, { method: "POST", headers: counterHeaders(f.deviceToken, { session: String(session.body.sessionToken) }), body: { cardToken: f.cardToken } });
    expect(earned.status).toBe(201);

    owner.user = ADMIN;
    await call(patchMerchant, { method: "PATCH", body: { id: f.merchantId, suspended: false } });
    owner.user = merchantOwner;
    expect((await call(patchProgram, { method: "PATCH", body: { goal: 8 } })).status).toBe(200);
  });

  it("commerce inconnu : 404 ; modification vide : 400", async () => {
    expect((await call(patchMerchant, { method: "PATCH", body: { id: "00000000-0000-4000-8000-000000000000", suspended: true } })).status).toBe(404);
    expect((await call(patchMerchant, { method: "PATCH", body: { id: f.merchantId } })).status).toBe(400);
  });
});

describe("outbox", () => {
  it("un événement Wallet en échec se relance ; un SMS ou un e-mail effacé, non", async () => {
    const [wallet] = await superDb
      .insert(outboxEvents)
      .values({ merchantId: f.merchantId, kind: "wallet.refresh", payload: { cardIds: [f.cardId] }, status: "failed", attempts: 8, lastError: "erreur" })
      .returning({ id: outboxEvents.id });
    const [sms] = await superDb
      .insert(outboxEvents)
      .values({ merchantId: f.merchantId, kind: "sms.send", payload: { template: "otp" }, status: "failed", attempts: 8 })
      .returning({ id: outboxEvents.id });
    const list = (await call(overview)).body as { outbox: { failed: { id: number; retryable: boolean }[] } };
    expect(list.outbox.failed.find((e) => e.id === wallet?.id)).toMatchObject({ retryable: true });
    expect(JSON.stringify(list.outbox)).not.toContain("payload");

    expect((await call(retryRoute, { method: "POST", body: { id: wallet?.id, merchantId: f.merchantId } })).status).toBe(200);
    const [row] = await superDb.select().from(outboxEvents).where(eq(outboxEvents.id, wallet?.id ?? 0));
    expect(row).toMatchObject({ status: "pending", attempts: 0 });
    expect((await call(retryRoute, { method: "POST", body: { id: sms?.id, merchantId: f.merchantId } })).status).toBe(400);
    expect((await call(retryRoute, { method: "POST", body: { id: wallet?.id, merchantId: f.merchantId } })).status).toBe(404); // plus en échec
  });
});
