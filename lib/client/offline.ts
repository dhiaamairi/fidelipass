// Comptoir hors ligne (dossier initial §20) : tampons et points gardés par la tablette pendant une
// coupure, 50 au plus, envoyés au retour du réseau avec leur clé d'idempotence (jamais comptés deux
// fois). Récompense, recherche par téléphone et inscription restent impossibles hors ligne : il faut
// la base. Le stockage local est injectable pour les tests ; il peut manquer (navigation privée).
import type { Translator } from "@/lib/i18n/translator";
import type { CounterCardSheet, CounterMethod } from "./counter";

export const OFFLINE_LIMIT = 50;
const QUEUE_KEY = "fp_offline_queue";
const CARDS_KEY = "fp_offline_cards";
const CARD_CACHE_SIZE = 50;

export type QueuedOperation = {
  idempotencyKey: string;
  cardToken: string;
  amount?: number;
  method: CounterMethod;
  queuedAt: string;
  // Session de l'employé qui a fait l'opération : elle est envoyée sous son nom, jamais un autre.
  sessionToken: string;
  firstName: string;
};

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readJson<T>(storage: KeyValueStorage | null, key: string, fallback: T): T {
  try {
    const raw = storage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(storage: KeyValueStorage | null, key: string, value: unknown): boolean {
  try {
    storage?.setItem(key, JSON.stringify(value));
    return storage !== null;
  } catch {
    return false;
  }
}

// Messages affichés : counter.json (card.queueFull, card.storageUnavailable).
export class OfflineQueueFullError extends Error {
  constructor() {
    super(`${OFFLINE_LIMIT} opérations déjà en attente : reconnectez la tablette avant de continuer.`);
    this.name = "OfflineQueueFullError";
  }
}

export class OfflineStorageError extends Error {
  constructor() {
    super("Stockage de la tablette indisponible : opération non gardée.");
    this.name = "OfflineStorageError";
  }
}

export function createOfflineQueue(storage: KeyValueStorage | null = browserStorage()) {
  const list = (): QueuedOperation[] => readJson<QueuedOperation[]>(storage, QUEUE_KEY, []);
  return {
    list,
    count: () => list().length,
    add(op: QueuedOperation): void {
      const ops = list();
      if (ops.some((o) => o.idempotencyKey === op.idempotencyKey)) return; // même clé : déjà en attente
      if (ops.length >= OFFLINE_LIMIT) throw new OfflineQueueFullError();
      if (!writeJson(storage, QUEUE_KEY, [...ops, op])) throw new OfflineStorageError();
    },
    remove(keys: string[]): void {
      const drop = new Set(keys);
      writeJson(
        storage,
        QUEUE_KEY,
        list().filter((o) => !drop.has(o.idempotencyKey)),
      );
    },
    // Opérations en attente sur une carte : le solde affiché hors ligne les ajoute.
    pendingFor: (cardToken: string) => list().filter((o) => o.cardToken === cardToken),
  };
}

export type OfflineQueue = ReturnType<typeof createOfflineQueue>;

// Dernières fiches vues : hors ligne, la carte s'affiche avec son dernier solde connu (« non à jour »).
export function createCardCache(storage: KeyValueStorage | null = browserStorage()) {
  const all = (): Record<string, CounterCardSheet & { savedAt: string }> => readJson(storage, CARDS_KEY, {});
  return {
    get: (cardToken: string) => all()[cardToken] ?? null,
    set(sheet: CounterCardSheet, now = new Date()): void {
      const entries = Object.entries(all()).filter(([token]) => token !== sheet.cardToken);
      // Les plus récentes d'abord ; au-delà de 50 cartes, les plus anciennes sont oubliées.
      const next = [[sheet.cardToken, { ...sheet, savedAt: now.toISOString() }] as const, ...entries].slice(0, CARD_CACHE_SIZE);
      writeJson(storage, CARDS_KEY, Object.fromEntries(next));
    },
  };
}

// Erreur réseau (pas de réponse du serveur) : seule cause qui met une opération en attente. Une
// erreur métier (délai, plafond) n'est jamais mise en file : le serveur a déjà répondu.
export function isNetworkError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "status" in error && (error as { status: unknown }).status === 0;
}

export type SyncResult =
  | { idempotencyKey: string; status: "accepted" | "duplicate"; card: { firstName: string; balance: number; goal: number } }
  | { idempotencyKey: string; status: "rejected"; code: string };

// Lots à envoyer : un par session d'employé (chaque opération part sous le nom de son auteur).
export function groupBySession(ops: QueuedOperation[]): Map<string, QueuedOperation[]> {
  const groups = new Map<string, QueuedOperation[]>();
  for (const op of ops) groups.set(op.sessionToken, [...(groups.get(op.sessionToken) ?? []), op]);
  return groups;
}

// Résumé lisible après l'envoi : « 3 tampons envoyés », « 1 refusé (délai entre deux tampons) ».
export function syncSummary(results: SyncResult[], expired: number, t: Translator<"counter">): string {
  const sent = results.filter((r) => r.status !== "rejected").length;
  const rejected = results.filter((r) => r.status === "rejected").length;
  const parts = [];
  if (sent > 0) parts.push(t("offline.sent", { count: sent }));
  if (rejected > 0) parts.push(t("offline.rejected", { count: rejected }));
  if (expired > 0) parts.push(t("offline.expired", { count: expired }));
  return parts.join(" · ");
}
