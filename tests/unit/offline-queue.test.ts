// File hors ligne de la tablette : 50 opérations au plus, jamais deux fois la même clé, stockage
// absent sans plantage, fiches gardées pour l'affichage hors ligne, résumé de l'envoi.
import { describe, expect, it } from "vitest";
import type { CounterCardSheet } from "@/lib/client/counter";
import { translator } from "@/lib/i18n/catalog";
import {
  createCardCache,
  createOfflineQueue,
  groupBySession,
  isNetworkError,
  OFFLINE_LIMIT,
  OfflineQueueFullError,
  OfflineStorageError,
  syncSummary,
  type KeyValueStorage,
  type QueuedOperation,
} from "@/lib/client/offline";

function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

const op = (n: number, session = "s1"): QueuedOperation => ({
  idempotencyKey: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  cardToken: n % 2 ? "carte-a-1234567890" : "carte-b-1234567890",
  method: "scan",
  queuedAt: new Date(2026, 9, 14, 10, n).toISOString(),
  sessionToken: session,
  firstName: "Nora",
});

describe("file hors ligne", () => {
  it("ajout, même clé ignorée, retrait, opérations par carte", () => {
    const queue = createOfflineQueue(memoryStorage());
    queue.add(op(1));
    queue.add(op(1));
    queue.add(op(2));
    expect(queue.count()).toBe(2);
    expect(queue.pendingFor("carte-a-1234567890")).toHaveLength(1);
    queue.remove([op(1).idempotencyKey]);
    expect(queue.list().map((o) => o.idempotencyKey)).toEqual([op(2).idempotencyKey]);
  });

  it(`${OFFLINE_LIMIT} opérations au plus`, () => {
    const queue = createOfflineQueue(memoryStorage());
    for (let i = 0; i < OFFLINE_LIMIT; i++) queue.add(op(i));
    expect(() => queue.add(op(999))).toThrow(OfflineQueueFullError);
  });

  it("sans stockage (navigation privée) : rien n'est gardé, l'erreur est claire", () => {
    const queue = createOfflineQueue(null);
    expect(queue.count()).toBe(0);
    expect(() => queue.add(op(1))).toThrow(OfflineStorageError);
  });

  it("un lot par session d'employé, dans l'ordre", () => {
    const groups = groupBySession([op(1, "a"), op(2, "b"), op(3, "a")]);
    expect([...groups.keys()]).toEqual(["a", "b"]);
    expect(groups.get("a")?.map((o) => o.idempotencyKey)).toEqual([op(1).idempotencyKey, op(3).idempotencyKey]);
  });

  it("seule une absence de réponse met en file (une erreur métier, jamais)", () => {
    expect(isNetworkError({ status: 0, code: "NETWORK" })).toBe(true);
    expect(isNetworkError({ status: 409, code: "COOLDOWN_ACTIVE" })).toBe(false);
    expect(isNetworkError(new Error("x"))).toBe(false);
  });

  it("résumé de l'envoi", () => {
    const card = { firstName: "Nora", balance: 3, goal: 10 };
    expect(
      syncSummary(
        [
          { idempotencyKey: "1", status: "accepted", card },
          { idempotencyKey: "2", status: "duplicate", card },
          { idempotencyKey: "3", status: "rejected", code: "COOLDOWN_ACTIVE" },
        ],
        1,
        translator("fr", "counter"),
      ),
    ).toBe("2 opérations hors ligne envoyées · 1 refusée par les règles (délai ou plafond du jour) · 1 perdue : session de l'employé expirée");
    expect(syncSummary([], 0, translator("fr", "counter"))).toBe("");
    expect(syncSummary([{ idempotencyKey: "1", status: "accepted", card }], 0, translator("de", "counter"))).toBe("1 Offline-Vorgang gesendet");
  });
});

describe("fiches gardées pour l'affichage hors ligne", () => {
  const sheet = (token: string, balance: number): CounterCardSheet => ({
    cardToken: token,
    firstName: "Nora",
    balance,
    goal: 10,
    remaining: 10 - balance,
    rewardAvailable: false,
    rewardLabel: "Café offert",
    programType: "stamps",
    askAmount: false,
    bonus: null,
    recent: [],
  });

  it("la dernière version de chaque carte, 50 cartes au plus (les plus anciennes oubliées)", () => {
    const cache = createCardCache(memoryStorage());
    cache.set(sheet("t-0", 1));
    cache.set(sheet("t-0", 2));
    expect(cache.get("t-0")?.balance).toBe(2);
    for (let i = 1; i <= 50; i++) cache.set(sheet(`t-${i}`, 0));
    expect(cache.get("t-0")).toBeNull();
    expect(cache.get("t-50")).not.toBeNull();
    expect(createCardCache(null).get("t-1")).toBeNull();
  });
});
