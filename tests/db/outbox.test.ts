// Outbox : SPEC §13 test 11, nettoyage des données personnelles, quota Google (SPEC §7.4).
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seal } from "@/lib/crypto/seal";
import { outboxEvents, notificationQuota } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { earn } from "@/lib/loyalty/transactions";
import {
  describeError,
  dispatchOutbox,
  dispatchOutboxSoon,
  MAX_OUTBOX_ATTEMPTS,
  OUTBOX_BACKOFF_SECONDS,
} from "@/lib/outbox/dispatch";
import { outboxHandlers, PermanentOutboxError, type OutboxHandlers } from "@/lib/outbox/handlers";
import { tryConsumeNotificationQuota } from "@/lib/wallet/quota";
import { superDb, setupTestDatabase } from "../helpers/db";
import { createLoyaltyFixture } from "../helpers/loyalty";

setupTestDatabase();

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const merchantId = randomUUID();

async function insertEvent(kind = "wallet.update", payload: unknown = { cardId: randomUUID(), reason: "earn" }) {
  const [row] = await superDb.insert(outboxEvents).values({ merchantId, kind, payload }).returning();
  if (!row) throw new Error("événement non créé");
  return row;
}

async function eventRow(id: number) {
  const [row] = await superDb.select().from(outboxEvents).where(eq(outboxEvents.id, id));
  if (!row) throw new Error("événement absent");
  return row;
}

function withFailingWalletUpdate(error: Error = new Error("Apple indisponible")): OutboxHandlers {
  return {
    ...outboxHandlers,
    "wallet.update": {
      ...outboxHandlers["wallet.update"],
      run: async () => {
        throw error;
      },
    },
  };
}

const secondsUntil = (date: Date) => (date.getTime() - Date.now()) / 1000;

describe("traitement (SPEC §13 test 11)", () => {
  it("un handler qui réussit : status done, done_at renseigné", async () => {
    const event = await insertEvent();
    expect(await dispatchOutbox()).toEqual({ claimed: 1, done: 1, retried: 0, failed: 0 });
    const row = await eventRow(event.id);
    expect(row).toMatchObject({ status: "done", attempts: 1, lastError: null });
    expect(row.doneAt).not.toBeNull();
  });

  it("un handler qui échoue repasse pending avec next_run_at futur (10 s)", async () => {
    const event = await insertEvent();
    expect(await dispatchOutbox(50, withFailingWalletUpdate())).toMatchObject({ claimed: 1, retried: 1 });
    const row = await eventRow(event.id);
    expect(row).toMatchObject({ status: "pending", attempts: 1, lastError: "Error: Apple indisponible" });
    expect(secondsUntil(row.nextRunAt)).toBeGreaterThan(8);
    expect(secondsUntil(row.nextRunAt)).toBeLessThanOrEqual(11); // horloges Node et PostgreSQL
  });

  it("délais 10 s, 1 min, 5 min, 30 min, 2 h, 12 h, 12 h puis failed au 8e échec", async () => {
    const event = await insertEvent();
    const handlers = withFailingWalletUpdate();
    const expected = [...OUTBOX_BACKOFF_SECONDS, 43200];
    for (let attempt = 1; attempt <= MAX_OUTBOX_ATTEMPTS; attempt++) {
      await dispatchOutbox(50, handlers);
      const row = await eventRow(event.id);
      expect(row.attempts).toBe(attempt);
      if (attempt < MAX_OUTBOX_ATTEMPTS) {
        expect(row.status).toBe("pending");
        const delay = expected[attempt - 1] ?? 0;
        expect(secondsUntil(row.nextRunAt)).toBeGreaterThan(delay - 3);
        expect(secondsUntil(row.nextRunAt)).toBeLessThanOrEqual(delay + 1); // horloges Node et PostgreSQL
        await superDb.update(outboxEvents).set({ nextRunAt: sql`now() - interval '1 second'` }).where(eq(outboxEvents.id, event.id));
      } else {
        expect(row.status).toBe("failed");
      }
    }
    expect(await dispatchOutbox(50, handlers)).toMatchObject({ claimed: 0 }); // plus jamais repris
  });

  it("un événement pas encore dû n'est pas traité", async () => {
    const event = await insertEvent();
    await superDb.update(outboxEvents).set({ nextRunAt: sql`now() + interval '1 hour'` }).where(eq(outboxEvents.id, event.id));
    expect(await dispatchOutbox()).toMatchObject({ claimed: 0 });
  });

  it("deux traitements lancés en parallèle ne prennent jamais la même ligne", async () => {
    for (let i = 0; i < 30; i++) await insertEvent();
    const seen: number[] = [];
    const recording: OutboxHandlers = {
      ...outboxHandlers,
      "wallet.update": {
        ...outboxHandlers["wallet.update"],
        run: async (_payload, ctx) => {
          seen.push(ctx.eventId);
          await new Promise((resolve) => setTimeout(resolve, 15));
        },
      },
    };
    const reports = await Promise.all([1, 2, 3, 4].map(() => dispatchOutbox(10, recording)));
    expect(reports.reduce((sum, r) => sum + r.claimed, 0)).toBe(30);
    expect(seen).toHaveLength(30);
    expect(new Set(seen).size).toBe(30);
  });

  it("type inconnu ou contenu invalide : failed immédiatement, sans nouvel essai", async () => {
    const unknown = await insertEvent("type.inconnu", {});
    const invalid = await insertEvent("wallet.update", { cardId: "pas-un-uuid", reason: "earn" });
    expect(await dispatchOutbox()).toMatchObject({ claimed: 2, failed: 2 });
    expect(await eventRow(unknown.id)).toMatchObject({ status: "failed", attempts: 1 });
    expect(await eventRow(invalid.id)).toMatchObject({ status: "failed", attempts: 1 });
  });

  it("PermanentOutboxError levée par un handler : failed immédiatement", async () => {
    const event = await insertEvent();
    await dispatchOutbox(50, withFailingWalletUpdate(new PermanentOutboxError("carte supprimée")));
    expect(await eventRow(event.id)).toMatchObject({ status: "failed", attempts: 1 });
  });

  it("dispatchOutboxSoon ne lève jamais d'exception", async () => {
    const event = await insertEvent("type.inconnu", {});
    await expect(dispatchOutboxSoon()).resolves.toBeUndefined();
    expect((await eventRow(event.id)).status).toBe("failed");
  });

  it("une écriture du comptoir est ensuite traitée par l'outbox", async () => {
    const f = await createLoyaltyFixture();
    await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
    expect(await dispatchOutbox()).toMatchObject({ claimed: 1, done: 1 });
  });
});

describe("données personnelles", () => {
  it("last_error ne contient ni téléphone ni email", () => {
    const message = describeError(new Error("refusé pour +33 6 12 34 56 78 et client@exemple.fr"));
    expect(message).toBe("Error: refusé pour [numéro masqué] et [email masqué]");
  });

  it("un SMS envoyé ne garde que son gabarit (le numéro est effacé)", async () => {
    const sealed = seal(JSON.stringify({ code: "123456" }));
    const event = await insertEvent("sms.send", { phone: "+33612345678", template: "otp", vars: {}, sealed });
    await dispatchOutbox();
    expect(await eventRow(event.id)).toMatchObject({ status: "done", payload: { template: "otp" } });
  });

  it("un SMS abandonné (contenu chiffré illisible) est effacé lui aussi", async () => {
    const event = await insertEvent("sms.send", { phone: "+33612345678", template: "otp", vars: {}, sealed: "x" });
    await dispatchOutbox();
    expect(await eventRow(event.id)).toMatchObject({ status: "failed", payload: { template: "otp" } });
  });
});

describe("quota Google : 3 notifications par carte sur 24 h glissantes", () => {
  it("la 4e notification est refusée", async () => {
    const f = await createLoyaltyFixture();
    const results: boolean[] = [];
    for (let i = 0; i < 4; i++) results.push(await withMerchant(f.merchantId, (tx) => tryConsumeNotificationQuota(tx, f.cardId)));
    expect(results).toEqual([true, true, true, false]);
    expect(await superDb.select().from(notificationQuota)).toHaveLength(3);
  });

  it("un envoi de plus de 24 h ne compte plus", async () => {
    const f = await createLoyaltyFixture();
    await superDb.insert(notificationQuota).values([
      { cardId: f.cardId, merchantId: f.merchantId, sentAt: sql`now() - interval '25 hours'` },
      { cardId: f.cardId, merchantId: f.merchantId },
      { cardId: f.cardId, merchantId: f.merchantId },
    ]);
    expect(await withMerchant(f.merchantId, (tx) => tryConsumeNotificationQuota(tx, f.cardId))).toBe(true);
    expect(await withMerchant(f.merchantId, (tx) => tryConsumeNotificationQuota(tx, f.cardId))).toBe(false);
  });

  it("des demandes simultanées ne dépassent jamais le quota", async () => {
    const f = await createLoyaltyFixture();
    const results = await Promise.all(
      Array.from({ length: 6 }, () => withMerchant(f.merchantId, (tx) => tryConsumeNotificationQuota(tx, f.cardId))),
    );
    expect(results.filter(Boolean)).toHaveLength(3);
  });
});
