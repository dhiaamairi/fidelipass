// Offres rééquilibrées (décision du 2026-10-24) : parrainage et chiffre d'affaires réservés à Pro,
// sans jamais bloquer le comptoir ni les cartes (règle 8).
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as overview } from "@/app/api/v1/dashboard/overview/route";
import { PATCH as patchProgram } from "@/app/api/v1/dashboard/program/route";
import { merchants, programs, subscriptions } from "@/lib/db/schema";
import { getCounterCard } from "@/lib/loyalty/cards";
import { getPublicMerchant } from "@/lib/loyalty/public";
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

beforeEach(async () => {
  f = await createLoyaltyFixture();
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
});

const essential = () => superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "active" });

describe("parrainage et montant au comptoir : options de l'offre Pro", () => {
  it("Essentiel : les activer → 403 PLAN_UPGRADE_REQUIRED ; les couper reste possible", async () => {
    await essential();
    expect((await call(patchProgram, { method: "PATCH", body: { referralEnabled: true } })).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
    expect((await call(patchProgram, { method: "PATCH", body: { askAmount: true } })).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
    expect((await call(patchProgram, { method: "PATCH", body: { referralEnabled: false, askAmount: false } })).status).toBe(200);
  });

  it("Pro (ou essai) : les activer est permis", async () => {
    expect((await call(patchProgram, { method: "PATCH", body: { referralEnabled: true, askAmount: true } })).status).toBe(200);
  });

  it("passage à Essentiel avec les options allumées : plus de parrainage affiché ni de montant demandé, le comptoir marche", async () => {
    await superDb.update(programs).set({ referralEnabled: true, referralBonus: 2, askAmount: true }).where(eq(programs.id, f.programId));
    expect((await getPublicMerchant(f.slug)).program.referralBonus).toBe(2);
    expect((await getCounterCard(f.merchantId, f.cardToken)).askAmount).toBe(true);
    await essential();
    expect((await getPublicMerchant(f.slug)).program.referralBonus).toBe(0);
    expect((await getCounterCard(f.merchantId, f.cardToken)).askAmount).toBe(false);
  });
});

describe("chiffre d'affaires : offre Pro", () => {
  it("Essentiel : l'accueil du tableau de bord reçoit revenue = null, le reste des chiffres reste là", async () => {
    await essential();
    const res = await call(overview);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ revenue: null, visits: expect.any(Number) });
  });

  it("Pro : chiffre d'affaires et panier moyen présents", async () => {
    expect((await call(overview)).body).toMatchObject({ revenue: { total: expect.any(Number) } });
  });
});
