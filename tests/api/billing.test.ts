// Stripe (SPEC §10, §13 test 12) et retour du lien magique. API Stripe simulée ; signatures réelles.
import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as authCallback } from "@/app/auth/callback/route";
import { POST as checkout } from "@/app/api/v1/dashboard/billing/checkout/route";
import { POST as portal } from "@/app/api/v1/dashboard/billing/portal/route";
import { POST as webhook } from "@/app/api/webhooks/stripe/route";
import { merchants, outboxEvents, processedWebhooks, subscriptions } from "@/lib/db/schema";
import { dispatchOutbox } from "@/lib/outbox/dispatch";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { owner, stripeApi, magicLink } = vi.hoisted(() => ({
  owner: { user: null as { id: string; email: string | null } | null },
  stripeApi: { customersCreate: vi.fn(), checkoutCreate: vi.fn(), portalCreate: vi.fn() },
  magicLink: { ok: true },
}));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  resolveOwnerSession: async () => ({ user: owner.user, setCookies: [] }),
  exchangeMagicLinkCode: async () => ({ ok: magicLink.ok, setCookies: magicLink.ok ? ["sb-session=ok; Path=/; HttpOnly"] : [] }),
}));
vi.mock("@/lib/billing/stripe-client", async () => {
  const { default: StripeSdk } = await import("stripe");
  const real = new StripeSdk("sk_test_factice"); // seulement pour vérifier les signatures, hors réseau
  return {
    stripeClient: () => ({
      customers: { create: stripeApi.customersCreate },
      checkout: { sessions: { create: stripeApi.checkoutCreate } },
      billingPortal: { sessions: { create: stripeApi.portalCreate } },
      webhooks: real.webhooks,
    }),
  };
});
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: vi.fn(),
}));

setupTestDatabase();

const WEBHOOK_SECRET = "whsec_test_secret";
const signer = new Stripe("sk_test_factice");
let f: LoyaltyFixture;

beforeEach(async () => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_factice");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", WEBHOOK_SECRET);
  vi.stubEnv("STRIPE_PRICE_ESSENTIAL_MONTH", "price_ess_month");
  vi.stubEnv("STRIPE_PRICE_PRO_YEAR", "price_pro_year");
  vi.stubEnv("APP_URL", "https://fidelipass.test");
  vi.spyOn(console, "info").mockImplementation(() => {});
  stripeApi.customersCreate.mockReset().mockResolvedValue({ id: "cus_nouveau" });
  stripeApi.checkoutCreate.mockReset().mockResolvedValue({ url: "https://checkout.stripe.com/c/pay/test" });
  stripeApi.portalCreate.mockReset().mockResolvedValue({ url: "https://billing.stripe.com/p/session/test" });
  magicLink.ok = true;
  f = await createLoyaltyFixture();
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Checkout et portail", () => {
  it("premier abonnement : client Stripe créé et enregistré, reste de l'essai commencé à l'inscription, metadata sur l'abonnement", async () => {
    const res = await call(checkout, { method: "POST", body: { plan: "pro", interval: "year" } });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ url: "https://checkout.stripe.com/c/pay/test" });
    expect(stripeApi.customersCreate).toHaveBeenCalledWith(
      expect.objectContaining({ email: owner.user?.email, metadata: { merchant_id: f.merchantId } }),
      { idempotencyKey: `customer-${f.merchantId}` },
    );
    const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
    expect(merchant?.stripeCustomerId).toBe("cus_nouveau");
    const trialEnd = Math.floor((merchant?.trialEndsAt.getTime() ?? 0) / 1000); // fin posée à l'inscription
    expect(trialEnd).toBeGreaterThan(Date.now() / 1000 + 14 * 86_400);
    expect(stripeApi.checkoutCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        customer: "cus_nouveau",
        line_items: [{ price: "price_pro_year", quantity: 1 }],
        payment_method_collection: "if_required",
        locale: "fr",
        metadata: { merchant_id: f.merchantId },
        subscription_data: {
          trial_end: trialEnd,
          trial_settings: { end_behavior: { missing_payment_method: "pause" } },
          metadata: { merchant_id: f.merchantId, plan: "pro", interval: "year" },
        },
      }),
    );
  });

  it("l'essai n'est offert qu'une fois ; le client Stripe existant est réutilisé", async () => {
    await superDb.update(merchants).set({ stripeCustomerId: "cus_existant" }).where(eq(merchants.id, f.merchantId));
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "canceled" });
    const res = await call(checkout, { method: "POST", body: { plan: "essential" } });
    expect(res.status).toBe(200); // permis même abonnement résilié : c'est ainsi qu'on régularise
    expect(stripeApi.customersCreate).not.toHaveBeenCalled();
    const params = stripeApi.checkoutCreate.mock.calls[0]?.[0] as { customer: string; subscription_data: Record<string, unknown> };
    expect(params.customer).toBe("cus_existant");
    expect(params.subscription_data).not.toHaveProperty("trial_end");
    expect(params.subscription_data).not.toHaveProperty("trial_period_days");
  });

  it("portail client", async () => {
    await superDb.update(merchants).set({ stripeCustomerId: "cus_existant" }).where(eq(merchants.id, f.merchantId));
    const res = await call(portal, { method: "POST" });
    expect(res.body).toEqual({ url: "https://billing.stripe.com/p/session/test" });
    // Pages Stripe dans la langue du tableau de bord (français par défaut, sans préférence).
    expect(stripeApi.portalCreate).toHaveBeenCalledWith({ customer: "cus_existant", locale: "fr", return_url: "https://fidelipass.test/dashboard/abonnement" });
  });
});

describe("Stripe non configuré", () => {
  it("Checkout et portail → 503 BILLING_UNAVAILABLE, aucun appel à Stripe", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const res = await call(checkout, { method: "POST", body: { plan: "pro", interval: "year" } });
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ error: { code: "BILLING_UNAVAILABLE" } });
    expect((await call(portal, { method: "POST" })).status).toBe(503);
    expect(stripeApi.customersCreate).not.toHaveBeenCalled();
    expect(stripeApi.checkoutCreate).not.toHaveBeenCalled();
  });

  it("prix de l'offre manquant → 503", async () => {
    const res = await call(checkout, { method: "POST", body: { plan: "pro", interval: "month" } }); // STRIPE_PRICE_PRO_MONTH absent
    expect(res.status).toBe(503);
    expect(stripeApi.checkoutCreate).not.toHaveBeenCalled();
  });
});

describe("webhook Stripe", () => {
  function subscriptionEvent(id: string, type: string, status: string, metadata: Record<string, string> = {}) {
    return {
      id,
      object: "event",
      type,
      created: 1_791_000_000,
      data: {
        object: {
          id: "sub_test",
          object: "subscription",
          customer: "cus_test",
          status,
          metadata,
          trial_end: 1_793_000_000,
          items: { data: [{ current_period_end: 1_795_000_000, price: { id: "price_pro_year", recurring: { interval: "year" } } }] },
        },
      },
    };
  }

  async function send(event: unknown, secret = WEBHOOK_SECRET) {
    const payload = JSON.stringify(event);
    const signature = signer.webhooks.generateTestHeaderString({ payload, secret });
    return call(webhook, { method: "POST", body: payload, headers: { "stripe-signature": signature } });
  }

  beforeEach(async () => {
    await superDb.update(merchants).set({ stripeCustomerId: "cus_test" }).where(eq(merchants.id, f.merchantId));
  });

  it("signature invalide ou absente → 400", async () => {
    expect((await send(subscriptionEvent("evt_1", "customer.subscription.created", "trialing"), "whsec_autre")).status).toBe(400);
    expect((await call(webhook, { method: "POST", body: "{}" })).status).toBe(400);
  });

  it("abonnement créé : enregistré avec offre, période, fin d'essai", async () => {
    const res = await send(subscriptionEvent("evt_1", "customer.subscription.created", "trialing", { plan: "pro" }));
    expect(res.body).toEqual({ received: true, outcome: "processed" });
    const [row] = await superDb.select().from(subscriptions).where(eq(subscriptions.merchantId, f.merchantId));
    expect(row).toMatchObject({ stripeSubId: "sub_test", plan: "pro", interval: "year", status: "trialing" });
    expect(row?.currentPeriodEnd?.getTime()).toBe(1_795_000_000_000);
    expect(row?.trialEnd?.getTime()).toBe(1_793_000_000_000);
  });

  it("test 12 : le même événement reçu deux fois n'est traité qu'une fois", async () => {
    await send(subscriptionEvent("evt_1", "customer.subscription.created", "trialing"));
    const replay = await send(subscriptionEvent("evt_1", "customer.subscription.created", "canceled"));
    expect(replay.body).toEqual({ received: true, outcome: "duplicate" });
    const [row] = await superDb.select().from(subscriptions).where(eq(subscriptions.merchantId, f.merchantId));
    expect(row?.status).toBe("trialing");
    expect(await superDb.select().from(processedWebhooks)).toHaveLength(1);
  });

  it("deux livraisons simultanées du même événement : une seule est traitée", async () => {
    const event = subscriptionEvent("evt_2", "customer.subscription.updated", "active");
    const results = await Promise.all([send(event), send(event)]);
    expect(results.map((r) => r.body.outcome).sort()).toEqual(["duplicate", "processed"]);
  });

  it("mise en pause puis suppression : paused puis canceled", async () => {
    await send(subscriptionEvent("evt_1", "customer.subscription.updated", "paused"));
    expect((await superDb.select().from(subscriptions))[0]?.status).toBe("paused");
    await send(subscriptionEvent("evt_2", "customer.subscription.deleted", "canceled"));
    expect((await superDb.select().from(subscriptions))[0]?.status).toBe("canceled");
  });

  it("paiement échoué et fin d'essai proche : email au patron via l'outbox", async () => {
    await send({ id: "evt_3", object: "event", type: "invoice.payment_failed", created: 1, data: { object: { id: "in_1", object: "invoice", customer: "cus_test" } } });
    await send(subscriptionEvent("evt_4", "customer.subscription.trial_will_end", "trialing"));
    const emails = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "email.send")).orderBy(outboxEvents.id);
    expect(emails.map((e) => e.payload)).toEqual([
      // Langue du commerce (merchants.locale) : français par défaut.
      { to: owner.user?.email, template: "payment_failed", vars: { merchant: "Comptoir Test" }, locale: "fr" },
      { to: owner.user?.email, template: "trial_will_end", vars: { merchant: "Comptoir Test", trialEnd: expect.any(String) }, locale: "fr" },
    ]);
    expect(await dispatchOutbox()).toMatchObject({ done: 2 });
    const sent = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "email.send")).orderBy(outboxEvents.id);
    expect(sent.map((e) => e.payload)).toEqual([{ template: "payment_failed" }, { template: "trial_will_end" }]); // adresses effacées
  });

  it("client Stripe inconnu ou événement non géré : ignoré sans erreur", async () => {
    await superDb.update(merchants).set({ stripeCustomerId: null }).where(eq(merchants.id, f.merchantId));
    expect((await send(subscriptionEvent("evt_5", "customer.subscription.created", "active"))).body).toEqual({ received: true, outcome: "ignored" });
    expect((await send(subscriptionEvent("evt_6", "customer.subscription.created", "active", { merchant_id: "00000000-0000-4000-8000-000000000000" }))).body).toMatchObject({ outcome: "ignored" });
    expect((await send({ id: "evt_7", object: "event", type: "checkout.session.completed", created: 1, data: { object: {} } })).body).toMatchObject({ outcome: "ignored" });
    expect(await superDb.select().from(subscriptions)).toHaveLength(0);
  });
});

describe("retour du lien magique", () => {
  it("code valide : session posée puis tableau de bord ; sinon page de connexion", async () => {
    const ok = await authCallback(new Request("http://localhost/auth/callback?code=abc"));
    expect(ok.status).toBe(303);
    expect(ok.headers.get("location")).toBe("https://fidelipass.test/dashboard");
    expect(ok.headers.get("set-cookie")).toContain("sb-session=ok");

    magicLink.ok = false;
    const ko = await authCallback(new Request("http://localhost/auth/callback?code=perime"));
    expect(ko.headers.get("location")).toBe("https://fidelipass.test/dashboard/connexion?erreur=lien");
    const noCode = await authCallback(new Request("http://localhost/auth/callback?next=https://pirate.example"));
    expect(noCode.headers.get("location")).toBe("https://fidelipass.test/dashboard/connexion?erreur=lien");
  });
});

// Corrections après l'audit de logique du 2026-10-24.
describe("webhook Stripe : offre, ordre et unicité de l'abonnement", () => {
  type Overrides = { subId?: string; status?: string; created?: number; priceId?: string; metadata?: Record<string, string> };
  function event(id: string, type: string, o: Overrides = {}) {
    return {
      id,
      object: "event",
      type,
      created: o.created ?? 1_791_000_000,
      data: {
        object: {
          id: o.subId ?? "sub_test",
          object: "subscription",
          customer: "cus_test",
          status: o.status ?? "active",
          metadata: o.metadata ?? {},
          trial_end: null,
          items: { data: [{ current_period_end: 1_795_000_000, price: { id: o.priceId ?? "price_pro_year", recurring: { interval: "year" } } }] },
        },
      },
    };
  }
  async function send(payloadEvent: unknown) {
    const payload = JSON.stringify(payloadEvent);
    const signature = signer.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
    return call(webhook, { method: "POST", body: payload, headers: { "stripe-signature": signature } });
  }
  const row = async () => (await superDb.select().from(subscriptions).where(eq(subscriptions.merchantId, f.merchantId)))[0];

  beforeEach(async () => {
    await superDb.update(merchants).set({ stripeCustomerId: "cus_test" }).where(eq(merchants.id, f.merchantId));
  });

  it("changement d'offre dans le portail : l'offre suit le prix facturé, pas le metadata du Checkout", async () => {
    await send(event("evt_1", "customer.subscription.created", { metadata: { plan: "pro" } }));
    expect((await row())?.plan).toBe("pro");
    await send(event("evt_2", "customer.subscription.updated", { priceId: "price_ess_month", metadata: { plan: "pro" }, created: 1_791_000_100 }));
    expect((await row())?.plan).toBe("essential");
  });

  it("un ancien abonnement résilié arrivé en retard n'écrase pas l'abonnement en cours", async () => {
    await send(event("evt_1", "customer.subscription.created", { subId: "sub_nouveau", status: "active" }));
    await send(event("evt_2", "customer.subscription.deleted", { subId: "sub_ancien", status: "canceled", created: 1_791_000_100 }));
    expect(await row()).toMatchObject({ stripeSubId: "sub_nouveau", status: "active" });
  });

  it("un événement plus ancien que le dernier appliqué est ignoré", async () => {
    await send(event("evt_2", "customer.subscription.updated", { status: "active", created: 1_791_000_100 }));
    await send(event("evt_1", "customer.subscription.created", { status: "trialing", created: 1_791_000_000 }));
    expect((await row())?.status).toBe("active");
  });

  it("après une résiliation, un nouvel abonnement remplace l'ancien", async () => {
    await send(event("evt_1", "customer.subscription.deleted", { subId: "sub_ancien", status: "canceled" }));
    await send(event("evt_2", "customer.subscription.created", { subId: "sub_nouveau", status: "active", created: 1_791_000_100 }));
    expect(await row()).toMatchObject({ stripeSubId: "sub_nouveau", status: "active" });
  });

  it("secret du webhook absent : 503 (configuration), pas une signature invalide", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    const res = await send(event("evt_1", "customer.subscription.created"));
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ error: { code: "BILLING_UNAVAILABLE" } });
  });
});

describe("Checkout avec un abonnement déjà en cours", () => {
  it.each(["trialing", "active", "past_due"] as const)("%s : 409 SUBSCRIPTION_ACTIVE, aucune session Stripe", async (status) => {
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status });
    const res = await call(checkout, { method: "POST", body: { plan: "pro", interval: "year" } });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: { code: "SUBSCRIPTION_ACTIVE" } });
    expect(stripeApi.checkoutCreate).not.toHaveBeenCalled();
  });

  it("en pause : un nouveau Checkout est permis (essai Stripe fini sans moyen de paiement)", async () => {
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "paused" });
    expect((await call(checkout, { method: "POST", body: { plan: "pro", interval: "year" } })).status).toBe(200);
  });
});
