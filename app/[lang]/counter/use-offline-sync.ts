"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ApiClientError } from "@/lib/client/api";
import { counterApi } from "@/lib/client/counter";
import { useT } from "@/lib/i18n/client";
import {
  createCardCache,
  createOfflineQueue,
  groupBySession,
  isNetworkError,
  syncSummary,
  type QueuedOperation,
  type SyncResult,
} from "@/lib/client/offline";

const queue = createOfflineQueue();
export const cardCache = createCardCache();
const FLUSH_INTERVAL_MS = 30_000;

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export type OfflineSync = {
  online: boolean;
  pending: number;
  notice: string | null;
  enqueue: (op: QueuedOperation) => void;
  pendingFor: (cardToken: string) => QueuedOperation[];
  cancel: (idempotencyKey: string) => void;
  markOffline: () => void;
  markOnline: () => void;
  dismissNotice: () => void;
};

// File des opérations hors ligne de la tablette : envoi au retour du réseau, puis toutes les 30 s.
// Chaque lot part sous la session de l'employé qui l'a fait ; une session expirée entre-temps rend
// ses opérations impossibles à attribuer : elles sont abandonnées et signalées.
export function useOfflineSync(onAuthError: (error: unknown) => boolean): OfflineSync {
  const browserOnline = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [networkDown, setNetworkDown] = useState(false);
  const [pending, setPending] = useState(() => queue.count());
  const [notice, setNotice] = useState<string | null>(null);
  const flushing = useRef(false);
  const down = useRef(false);
  // Gestionnaire d'erreur d'authentification le plus récent, sans relancer l'envoi à chaque rendu.
  const authError = useRef(onAuthError);
  const t = useT("counter");
  const translate = useRef(t);
  useEffect(() => {
    authError.current = onAuthError;
    translate.current = t;
  });

  const setDown = useCallback((value: boolean) => {
    down.current = value;
    setNetworkDown(value);
  }, []);

  const flush = useCallback(async () => {
    if (flushing.current || queue.count() === 0) return;
    flushing.current = true;
    const results: SyncResult[] = [];
    let expired = 0;
    try {
      for (const [sessionToken, ops] of groupBySession(queue.list())) {
        try {
          const response = await counterApi<{ results: SyncResult[] }>("/api/v1/counter/sync", {
            method: "POST",
            sessionToken,
            body: { operations: ops.map(({ idempotencyKey, cardToken, amount, method }) => ({ idempotencyKey, cardToken, amount, method })) },
          });
          queue.remove(response.results.map((r) => r.idempotencyKey));
          results.push(...response.results);
          setDown(false);
        } catch (error) {
          if (isNetworkError(error)) {
            setDown(true);
            break; // toujours hors ligne : on réessaiera
          }
          if (error instanceof ApiClientError && error.code === "STAFF_SESSION_EXPIRED") {
            queue.remove(ops.map((o) => o.idempotencyKey));
            expired += ops.length;
            continue;
          }
          authError.current(error); // appareil révoqué : la tablette repasse à l'activation
          break;
        }
      }
    } finally {
      flushing.current = false;
      setPending(queue.count());
      const summary = syncSummary(results, expired, translate.current);
      if (summary) setNotice(summary);
    }
  }, [setDown]);

  useEffect(() => {
    if (!browserOnline) return;
    void flush();
    const timer = setInterval(() => void flush(), FLUSH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [browserOnline, flush]);

  return {
    online: browserOnline && !networkDown,
    pending,
    notice,
    enqueue(op) {
      queue.add(op);
      setDown(true);
      setPending(queue.count());
    },
    pendingFor: (cardToken) => queue.pendingFor(cardToken),
    // Annuler une opération pas encore envoyée : elle est simplement retirée de la file.
    cancel(idempotencyKey) {
      queue.remove([idempotencyKey]);
      setPending(queue.count());
    },
    markOffline: () => setDown(true),
    // Le serveur a répondu : réseau revenu, la file part tout de suite.
    markOnline: () => {
      if (!down.current) return;
      setDown(false);
      void flush();
    },
    dismissNotice: () => setNotice(null),
  };
}
