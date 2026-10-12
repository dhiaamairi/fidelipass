"use client";

import { useEffect, useState } from "react";

// Heure courante pour les libellés « il y a 3 jours », rafraîchie chaque minute (lue une fois
// au montage plutôt qu'à chaque rendu : un rendu doit rester pur).
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
