"use client";

import { useEffect, useState } from "react";
import { counterApi } from "@/lib/client/counter";

// La boutique a-t-elle un présentoir NFC actif (offre Pro) ? Si oui, l'écran du comptoir invite le
// client à poser son téléphone sur l'autocollant, collé sur le support juste sous l'écran (la
// tablette ne peut pas lire un téléphone elle-même). Relu à chaque `version` : après la fenêtre
// QR / NFC, où le présentoir se crée. Une erreur (offre Essentiel, réseau) garde l'état connu.
export function useNfcStand(version: number): boolean {
  const [active, setActive] = useState(false);
  useEffect(() => {
    let live = true;
    counterApi<{ path: string | null }>("/api/v1/counter/nfc-stand").then(
      (stand) => live && setActive(stand.path !== null),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [version]);
  return active;
}
