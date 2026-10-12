// /api/internal/outbox/dispatch : protégée par CRON_SECRET, appelée en GET par Vercel Cron.
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/internal/outbox/dispatch/route";
import { outboxEvents } from "@/lib/db/schema";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call } from "../helpers/http";

setupTestDatabase();

const SECRET = "secret-de-test-du-cron-0123456789";

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("route du cron de l'outbox", () => {
  it("sans secret ou avec un mauvais secret : 401", async () => {
    const attempts: Record<string, string>[] = [{}, { authorization: "Bearer mauvais-secret" }, { authorization: SECRET }];
    for (const headers of attempts) {
      const res = await call(POST, { method: "POST", headers });
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
    }
  });

  it("CRON_SECRET absent côté serveur : tout est refusé", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call(POST, { method: "POST", headers: { authorization: "Bearer " } })).status).toBe(401);
  });

  it("avec le bon secret, en GET (Vercel Cron) comme en POST : traite les événements dus", async () => {
    await superDb.insert(outboxEvents).values({
      merchantId: randomUUID(),
      kind: "wallet.update",
      payload: { cardId: randomUUID(), reason: "earn" },
    });
    const res = await call(GET, { headers: { authorization: `Bearer ${SECRET}` } });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ claimed: 1, done: 1, retried: 0, failed: 0 });
    const again = await call(POST, { method: "POST", headers: { authorization: `Bearer ${SECRET}` } });
    expect(again.body).toEqual({ claimed: 0, done: 0, retried: 0, failed: 0 });
  });
});
