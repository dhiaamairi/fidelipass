"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { clientTranslator } from "@/lib/i18n/client";
import { api, ApiClientError } from "./api";

type State<T> = { data: T | null; error: ApiClientError | null; loading: boolean };

// Lecture d'une ressource de l'API. `onAuthError` intercepte une session expirée (retour à la
// connexion) ; `reload` relit la ressource en gardant l'ancienne valeur affichée.
export function useApiData<T>(path: string | null, onAuthError?: (error: unknown) => boolean) {
  const [state, setState] = useState<State<T>>({ data: null, error: null, loading: path !== null });
  const [version, setVersion] = useState(0);
  const handleError = useEffectEvent((error: unknown) => {
    if (onAuthError?.(error)) return;
    const apiError = error instanceof ApiClientError ? error : new ApiClientError(0, "UNKNOWN", clientTranslator("common")("api.unexpected"));
    setState((prev) => ({ ...prev, error: apiError, loading: false }));
  });

  useEffect(() => {
    if (path === null) return;
    let active = true;
    api<T>(path).then(
      (data) => active && setState({ data, error: null, loading: false }),
      (error: unknown) => active && handleError(error),
    );
    return () => {
      active = false;
    };
  }, [path, version]);

  return {
    ...state,
    reload: () => {
      setState((prev) => ({ ...prev, loading: true }));
      setVersion((v) => v + 1);
    },
    setData: (data: T) => setState({ data, error: null, loading: false }),
  };
}
