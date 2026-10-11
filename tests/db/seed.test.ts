import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { sha256Hex, verifyPin } from "@/lib/auth/hashing";
import { merchants, pairingCodes, programs, staff, stores } from "@/lib/db/schema";
import { DEMO, seedDemo } from "@/scripts/seed/demo";
import { superDb, setupTestDatabase } from "../helpers/db";

setupTestDatabase();

describe("seed de démonstration", () => {
  it("crée le Barbier Démo avec sa boutique, son programme et ses deux employés", async () => {
    const result = await seedDemo();
    expect(result.created).toBe(true);

    const [merchant] = await superDb.select().from(merchants).where(eq(merchants.slug, DEMO.slug));
    expect(merchant).toMatchObject({ id: result.merchantId, name: "Barbier Démo", ownerEmail: DEMO.ownerEmail });
    expect(await superDb.select().from(stores)).toHaveLength(1);

    const [program] = await superDb.select().from(programs);
    expect(program).toMatchObject({
      type: "stamps",
      goal: 10,
      rewardLabel: "Coupe offerte",
      cooldownMinutes: 120,
      maxPerDay: 3,
      welcomeStamps: 1,
    });

    const members = await superDb.select().from(staff);
    const owner = members.find((m) => m.role === "owner");
    const employee = members.find((m) => m.role === "staff");
    expect(members).toHaveLength(2);
    expect(owner?.pinHash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPin(owner?.pinHash ?? "", DEMO.pins.owner)).toBe(true);
    expect(await verifyPin(employee?.pinHash ?? "", DEMO.pins.staff)).toBe(true);
    expect(await verifyPin(employee?.pinHash ?? "", DEMO.pins.owner)).toBe(false);
  });

  it("enregistre le code d'appairage haché, valable 10 minutes", async () => {
    await seedDemo();
    const [code] = await superDb.select().from(pairingCodes);
    expect(code?.codeHash).toBe(sha256Hex(DEMO.pairingCode));
    expect(code?.usedAt).toBeNull();
    const remainingMs = (code?.expiresAt.getTime() ?? 0) - Date.now();
    expect(remainingMs).toBeGreaterThan(9 * 60_000);
    expect(remainingMs).toBeLessThanOrEqual(10 * 60_000 + 5_000);
  });

  it("peut être relancé : rien n'est dupliqué et le code d'appairage est renouvelé", async () => {
    const first = await seedDemo();
    await superDb.update(pairingCodes).set({ usedAt: new Date() });
    const second = await seedDemo();

    expect(second).toMatchObject({ merchantId: first.merchantId, created: false });
    expect(await superDb.select().from(merchants)).toHaveLength(1);
    expect(await superDb.select().from(staff)).toHaveLength(2);
    const [code] = await superDb.select().from(pairingCodes);
    expect(code?.usedAt).toBeNull();
  });
});
