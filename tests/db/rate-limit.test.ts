import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { rateLimits } from "@/lib/db/schema";
import { assertRateLimit, consumeRateLimit, rateLimitKeys } from "@/lib/fraud/rateLimit";
import { superDb, setupTestDatabase } from "../helpers/db";

setupTestDatabase();

describe("limite de débit à fenêtre fixe (SPEC §12)", () => {
  it("accepte jusqu'à la limite puis refuse avec un délai d'attente", async () => {
    const rule = { key: "test:a", limit: 3, windowSeconds: 3600 };
    for (let i = 0; i < 3; i++) expect((await consumeRateLimit(rule)).allowed).toBe(true);
    const refused = await consumeRateLimit(rule);
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfter).toBeGreaterThan(0);
    expect(refused.retryAfter).toBeLessThanOrEqual(3600);
  });

  it("assertRateLimit lève RATE_LIMITED avec retryAfter", async () => {
    const rule = { key: "test:b", limit: 1, windowSeconds: 60 };
    await assertRateLimit(rule);
    const error = await assertRateLimit(rule).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 429, code: "RATE_LIMITED" });
    expect((error as ApiError).extra.retryAfter).toBeGreaterThan(0);
  });

  it("chaque clé a son propre compteur", async () => {
    await consumeRateLimit({ key: "test:c", limit: 1, windowSeconds: 60 });
    expect((await consumeRateLimit({ key: "test:d", limit: 1, windowSeconds: 60 })).allowed).toBe(true);
  });

  it("ni le téléphone ni l'IP n'apparaissent en clair dans les clés", async () => {
    await consumeRateLimit({ key: rateLimitKeys.phone("otp", "+33612345678"), limit: 3, windowSeconds: 3600 });
    await consumeRateLimit({ key: rateLimitKeys.ip("enroll", "203.0.113.7"), limit: 10, windowSeconds: 3600 });
    const keys = (await superDb.select({ key: rateLimits.key }).from(rateLimits)).map((r) => r.key);
    expect(keys).toHaveLength(2);
    expect(keys.join(" ")).not.toMatch(/612345678|203\.0\.113\.7/);
    expect(keys).toContainEqual(expect.stringMatching(/^otp:phone:[0-9a-f]{64}$/));
    expect(keys).toContainEqual(expect.stringMatching(/^enroll:ip:[0-9a-f]{64}$/));
  });
});
