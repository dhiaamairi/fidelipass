"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { counterApi, type CheckinRequest } from "@/lib/client/counter";
import { haptic } from "@/lib/client/haptics";
import { isNetworkError } from "@/lib/client/offline";
import type { OfflineSync } from "./use-offline-sync";

const POLL_MS = 3000;

// Petit carillon (Web Audio, sans fichier) quand un client vient de scanner le QR du comptoir.
function chime() {
  try {
    const ctx = new AudioContext();
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
    for (const [i, frequency] of [880, 1320].entries()) {
      const tone = ctx.createOscillator();
      tone.frequency.value = frequency;
      tone.connect(gain);
      tone.start(ctx.currentTime + i * 0.12);
      tone.stop(ctx.currentTime + 0.5);
    }
    setTimeout(() => void ctx.close(), 800);
  } catch {
    // son indisponible (navigateur, réglages) : la demande s'affiche quand même
  }
}

// Demandes de tampon de la boutique, relues toutes les 3 s tant que l'écran est visible (aucun accès
// direct à la base depuis la tablette : CLAUDE.md règle 1). Une nouvelle demande sonne et vibre.
export function useCheckinRequests(offline: OfflineSync, onAuthError: (error: unknown) => boolean) {
  const [requests, setRequests] = useState<CheckinRequest[]>([]);
  const known = useRef<Set<string> | null>(null);

  const onResult = useEffectEvent((next: CheckinRequest[]) => {
    offline.markOnline();
    const fresh = known.current ? next.filter((r) => !known.current?.has(r.id)) : [];
    if (fresh.length > 0) {
      chime();
      haptic("tap");
    }
    known.current = new Set(next.map((r) => r.id));
    setRequests(next);
  });
  const onError = useEffectEvent((error: unknown) => {
    if (isNetworkError(error)) offline.markOffline();
    else onAuthError(error);
  });

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function tick() {
      if (document.visibilityState === "visible") {
        try {
          const { requests: next } = await counterApi<{ requests: CheckinRequest[] }>("/api/v1/counter/requests");
          if (active) onResult(next);
        } catch (error) {
          if (active) onError(error);
        }
      }
      if (active) timer = setTimeout(tick, POLL_MS);
    }
    void tick();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  return {
    requests,
    // Traitée au comptoir : elle disparaît tout de suite, sans attendre la prochaine lecture.
    remove: (id: string) => setRequests((current) => current.filter((r) => r.id !== id)),
  };
}
