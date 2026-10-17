"use client";

import { useRef } from "react";
import { ApiClientError } from "@/lib/client/api";

// Une clé Idempotency-Key par action de l'employé. Si le réseau coupe, la réponse a pu se perdre
// après l'écriture : le nouvel essai garde la même clé, et le serveur rejoue sans doubler le tampon.
export function useIdempotencyKey() {
  const key = useRef<string | null>(null);
  return {
    async run<T>(request: (idempotencyKey: string) => Promise<T>): Promise<T> {
      key.current ??= crypto.randomUUID();
      try {
        const result = await request(key.current);
        key.current = null;
        return result;
      } catch (error) {
        if (!(error instanceof ApiClientError && error.code === "NETWORK")) key.current = null;
        throw error;
      }
    },
    // La demande change (autre montant) : ce n'est plus un nouvel essai de la même action.
    reset() {
      key.current = null;
    },
  };
}
