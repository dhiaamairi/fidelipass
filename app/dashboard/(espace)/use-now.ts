"use client";

import { useEffect, useState } from "react";

// Heure courante pour les libellés « il y a 3 jours », rafraîchie chaque minute (lue une fois
// au montage plutôt qu'à chaque rendu : un rendu doit rester pur). Relue aussi dès que la page
// réapparaît : Next garde les pages quittées en mémoire, leur heure serait sinon périmée.
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const resume = setTimeout(tick, 0);
    const timer = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(resume);
      clearInterval(timer);
    };
  }, [intervalMs]);
  return now;
}
