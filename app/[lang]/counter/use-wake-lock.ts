"use client";

// Tablette du comptoir : l'écran reste allumé tant que l'application est ouverte (API Wake Lock).
// Le navigateur relâche le verrou quand l'onglet passe en arrière-plan : on le reprend au retour.
// Refusé (batterie faible, navigateur ancien) : sans effet, l'application fonctionne pareil.
import { useEffect } from "react";

export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) await next.release();
        else lock = next;
      } catch {
        // Refusé par le système : rien à faire.
      }
    };
    void acquire();
    const onVisibility = () => void acquire();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void lock?.release().catch(() => {});
    };
  }, [enabled]);
}
