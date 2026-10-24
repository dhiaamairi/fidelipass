"use client";

import { useEffect, useState } from "react";
import { counterApi } from "@/lib/client/counter";
import type { CounterGiftSettings } from "@/lib/client/gift-cards";

// Cartes cadeaux à la tablette : vente proposée (offre Pro, réglage du commerçant) et saisie d'un code
// tant qu'une carte vendue peut servir. Relu à chaque `version` (après une vente, la saisie s'ouvre).
// Une erreur (réseau) garde l'état connu.
export function useGiftSettings(version: number): CounterGiftSettings | null {
  const [settings, setSettings] = useState<CounterGiftSettings | null>(null);
  useEffect(() => {
    let live = true;
    counterApi<CounterGiftSettings>("/api/v1/counter/gift-cards").then(
      (next) => live && setSettings(next),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [version]);
  return settings;
}
