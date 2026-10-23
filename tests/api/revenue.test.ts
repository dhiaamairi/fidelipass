// Montant d'achat facultatif sur les cartes à tampons : chiffre d'affaires et panier moyen de la
// vue d'ensemble (passages avec montant, non annulés ; ni bienvenue ni parrainage).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getOverview } from "@/lib/dashboard/overview";
import { earn, voidTransaction } from "@/lib/loyalty/transactions";
import { setupTestDatabase } from "../helpers/db";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { afterMock } = vi.hoisted(() => ({ afterMock: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: afterMock }));

setupTestDatabase();

let f: LoyaltyFixture;
beforeEach(async () => {
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 50 });
});

const period = () => ({ from: new Date(Date.now() - 86_400_000), to: new Date(Date.now() + 60_000) });

describe("chiffre d'affaires", () => {
  it("cartes à tampons : montant facultatif, un tampon quel que soit le montant", async () => {
    const withAmount = await earn(f.actor(), { cardToken: f.cardToken, method: "scan", amount: 12.5 });
    expect(withAmount.card.balance).toBe(1);
    await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
    await earn(f.actor(), { cardToken: f.cardToken, method: "scan", amount: 7.5 });
    const voided = await earn(f.actor(), { cardToken: f.cardToken, method: "scan", amount: 100 });
    await voidTransaction(f.actor(), { transactionId: voided.transactionId });

    const overview = await getOverview(f.merchantId, period());
    expect(overview.visits).toBe(3);
    expect(overview.revenue).toEqual({ total: 20, visitsWithAmount: 2, averageBasket: 10 });
  });

  it("sans montant saisi : 0 € et pas de panier moyen", async () => {
    await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
    expect((await getOverview(f.merchantId, period())).revenue).toEqual({ total: 0, visitsWithAmount: 0, averageBasket: null });
  });
});
