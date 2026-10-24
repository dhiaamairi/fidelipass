// Essai gratuit commencé à l'inscription (merchants.trial_ends_at, TRIAL_DAYS) : tout est ouvert
// pendant l'essai ; passé la date sans offre choisie, tableau de bord en lecture seule et relances
// arrêtées, mais le comptoir et les cartes continuent (CLAUDE.md règle 8).
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { POST as counterEarn } from "@/app/api/v1/counter/transactions/route";
import { GET as getAccount } from "@/app/api/v1/dashboard/account/route";
import { DELETE as deleteCustomer } from "@/app/api/v1/dashboard/customers/[id]/route";
import { GET as getProgram, PATCH as patchProgram } from "@/app/api/v1/dashboard/program/route";
import { TRIAL_DAYS } from "@/lib/billing/offer";
import { stripeTrialEnd } from "@/lib/billing/stripe";
import { campaignsAllowed } from "@/lib/billing/subscription";
import { merchants, subscriptions } from "@/lib/db/schema";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { owner } = vi.hoisted(() => ({ owner: { user: null as { id: string; email: string | null } | null } }));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  resolveOwnerSession: async () => ({ user: owner.user, setCookies: [] }),
}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));

setupTestDatabase();

let f: LoyaltyFixture;

beforeEach(async () => {
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100 });
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
});

const endTrial = () => superDb.update(merchants).set({ trialEndsAt: sql`now() - interval '1 minute'` }).where(eq(merchants.id, f.merchantId));

describe("essai gratuit dès l'inscription", () => {
  it(`la base pose la fin de l'essai à l'inscription : ${TRIAL_DAYS} jours`, async () => {
    const [row] = await superDb
      .select({ days: sql<number>`round(extract(epoch from ${merchants.trialEndsAt} - ${merchants.createdAt}) / 86400)::int` })
      .from(merchants)
      .where(eq(merchants.id, f.merchantId));
    expect(row?.days).toBe(TRIAL_DAYS);
  });

  it("pendant l'essai : tout est ouvert, et le compte donne la date de fin", async () => {
    const account = await call(getAccount);
    expect(account.body).toMatchObject({ subscription: null, plan: "pro", trial: { expired: false } });
    expect((await call(patchProgram, { method: "PATCH", body: { goal: 8 } })).status).toBe(200);
    expect(await campaignsAllowed(f.merchantId)).toBe(true);
  });

  it("essai terminé sans offre : écriture → 402 TRIAL_EXPIRED, lecture OK, relances arrêtées, comptoir et RGPD toujours possibles", async () => {
    await endTrial();
    expect((await call(getAccount)).body).toMatchObject({ trial: { expired: true } });
    const write = await call(patchProgram, { method: "PATCH", body: { goal: 8 } });
    expect(write.status).toBe(402);
    expect(write.body).toMatchObject({ error: { code: "TRIAL_EXPIRED" } });
    expect((await call(getProgram)).status).toBe(200);
    expect(await campaignsAllowed(f.merchantId)).toBe(false);

    const session = await call(login, { method: "POST", headers: counterHeaders(f.deviceToken, { idempotencyKey: false }), body: { pin: f.staff.employee.pin } });
    const earned = await call(counterEarn, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session: String(session.body.sessionToken) }),
      body: { cardToken: f.cardToken },
    });
    expect(earned.status).toBe(201);
    expect((await call(deleteCustomer, { method: "DELETE", params: { id: f.customerId } })).body).toEqual({ erased: true });
  });

  it("une offre choisie remplace l'essai : la date de fin d'essai ne compte plus", async () => {
    await endTrial();
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "active" });
    expect((await call(getAccount)).body).toMatchObject({ trial: null, subscription: { status: "active" } });
    expect((await call(patchProgram, { method: "PATCH", body: { goal: 8 } })).status).toBe(200);
  });
});

describe("essai repris par Stripe", () => {
  const now = Date.UTC(2026, 9, 24, 12);
  const day = 86_400_000;

  it("même date de fin que l'essai commencé à l'inscription", () => {
    expect(stripeTrialEnd(new Date(now + 10 * day), false, now)).toBe(Math.floor((now + 10 * day) / 1000));
  });

  it("moins de 48 h restantes, essai fini ou déjà abonné : paiement tout de suite", () => {
    expect(stripeTrialEnd(new Date(now + 47 * 3600 * 1000), false, now)).toBeNull();
    expect(stripeTrialEnd(new Date(now - day), false, now)).toBeNull();
    expect(stripeTrialEnd(new Date(now + 10 * day), true, now)).toBeNull();
  });
});
