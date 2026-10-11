import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { computeDelta, progress, rewardAvailable, rewardJustUnlocked } from "@/lib/loyalty/engine";

const at = new Date("2026-10-11T10:00:00Z");

describe("computeDelta", () => {
  it("programme à tampons : toujours 1, montant ignoré", () => {
    expect(computeDelta({ type: "stamps", pointsPerUnit: "1" }, { at })).toBe(1);
    expect(computeDelta({ type: "stamps", pointsPerUnit: "1" }, { amount: 250, at })).toBe(1);
  });

  it("programme à points : arrondi inférieur de montant × points par unité", () => {
    expect(computeDelta({ type: "points", pointsPerUnit: "1.00" }, { amount: 25.5, at })).toBe(25);
    expect(computeDelta({ type: "points", pointsPerUnit: "1.50" }, { amount: 10.1, at })).toBe(15);
    expect(computeDelta({ type: "points", pointsPerUnit: 2 }, { amount: 0.29, at })).toBe(0);
  });

  it("calcule en centimes, sans erreur d'arrondi des flottants", () => {
    // En flottants, 0.29 × 100 = 28.999… et floor donnerait 28.
    expect(computeDelta({ type: "points", pointsPerUnit: "100" }, { amount: 0.29, at })).toBe(29);
    expect(computeDelta({ type: "points", pointsPerUnit: "0.10" }, { amount: 19.99, at })).toBe(1);
  });

  it("programme à points sans montant positif : AMOUNT_REQUIRED", () => {
    for (const amount of [undefined, 0, -5, Number.NaN]) {
      expect(() => computeDelta({ type: "points", pointsPerUnit: "1" }, { amount, at })).toThrow(ApiError);
      try {
        computeDelta({ type: "points", pointsPerUnit: "1" }, { amount, at });
      } catch (error) {
        expect(error).toMatchObject({ status: 400, code: "AMOUNT_REQUIRED" });
      }
    }
  });
});

describe("récompense et progression (objectif figé sur la carte)", () => {
  it("rewardAvailable compare le solde à l'objectif de la carte", () => {
    expect(rewardAvailable({ balance: 9, goal: 10 })).toBe(false);
    expect(rewardAvailable({ balance: 10, goal: 10 })).toBe(true);
    expect(rewardAvailable({ balance: -1, goal: 10 })).toBe(false);
  });

  it("progress donne le reste à faire, jamais négatif", () => {
    expect(progress({ balance: 7, goal: 10 })).toEqual({ current: 7, goal: 10, remaining: 3 });
    expect(progress({ balance: 12, goal: 10 })).toEqual({ current: 12, goal: 10, remaining: 0 });
  });

  it("rewardJustUnlocked ne vaut que lors du franchissement de l'objectif", () => {
    expect(rewardJustUnlocked(9, 10, 10)).toBe(true);
    expect(rewardJustUnlocked(10, 11, 10)).toBe(false);
    expect(rewardJustUnlocked(8, 9, 10)).toBe(false);
  });
});
