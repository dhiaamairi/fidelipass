// Options réglées par le commerçant (écran Programme) : coupées par défaut ; rien ne change pour
// ses clients ni au comptoir tant qu'elles le sont.
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getMerchant } from "@/app/api/v1/public/merchants/[slug]/route";
import { programs } from "@/lib/db/schema";
import { getProgram, updateProgram } from "@/lib/dashboard/program";
import { getCounterCard } from "@/lib/loyalty/cards";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { afterMock } = vi.hoisted(() => ({ afterMock: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: afterMock }));

setupTestDatabase();

let f: LoyaltyFixture;
beforeEach(async () => {
  f = await createLoyaltyFixture();
});

describe("options du commerçant", () => {
  it("coupées par défaut : pas de parrainage annoncé, pas de champ montant au comptoir", async () => {
    expect(await getProgram(f.merchantId)).toMatchObject({ referralEnabled: false, referralBonus: 1, askAmount: false });
    expect((await call(getMerchant, { params: { slug: f.slug } })).body).toMatchObject({ program: { referralBonus: 0 } });
    expect((await getCounterCard(f.merchantId, f.cardToken)).askAmount).toBe(false);
  });

  it("le commerçant les active et les règle", async () => {
    const updated = await updateProgram(f.merchantId, { referralEnabled: true, referralBonus: 2, askAmount: true }, "owner-test");
    expect(updated).toMatchObject({ referralEnabled: true, referralBonus: 2, askAmount: true });
    expect((await call(getMerchant, { params: { slug: f.slug } })).body).toMatchObject({ program: { referralBonus: 2 } });
    expect((await getCounterCard(f.merchantId, f.cardToken)).askAmount).toBe(true);
  });

  it("programme à points : le montant est toujours demandé au comptoir", async () => {
    await superDb.update(programs).set({ type: "points" }).where(eq(programs.id, f.programId));
    expect((await getCounterCard(f.merchantId, f.cardToken)).askAmount).toBe(true);
  });
});
