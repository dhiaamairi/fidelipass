"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { PageSpinner } from "@/components/ui";
import { ApiClientError } from "@/lib/client/api";
import { counterApi, deviceStore, staffStore, type StaffSession } from "@/lib/client/counter";
import { ActivateScreen } from "./activate-screen";
import { CounterStage } from "./counter-stage";
import { PinScreen } from "./pin-screen";
import { useWakeLock } from "./use-wake-lock";

const noSubscribe = () => () => {};

// Les jetons sont dans le stockage du navigateur : rien à afficher avant d'être côté client.
export function CounterApp() {
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  // Hors ligne, une tablette rechargée rouvre quand même le comptoir (public/counter-sw.js).
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/counter-sw.js", { scope: "/counter" }).catch(() => {
      // navigateur sans service worker : le comptoir fonctionne, sans rechargement hors ligne
    });
  }, []);
  return mounted ? <CounterRoot /> : <PageSpinner />;
}

function CounterRoot() {
  const [hasDevice, setHasDevice] = useState(() => deviceStore.get() !== null);
  const [session, setSession] = useState<StaffSession | null>(() => staffStore.get());
  const [notice, setNotice] = useState<string | null>(null);
  useWakeLock(hasDevice); // appareil activé : écran toujours allumé au comptoir

  // Jeton d'appareil refusé (révoqué par le patron) ou session employé expirée : retour à l'étape voulue.
  function handleAuthError(error: unknown): boolean {
    if (!(error instanceof ApiClientError)) return false;
    if (error.code === "DEVICE_UNKNOWN" || error.code === "DEVICE_REVOKED") {
      deviceStore.clear();
      setSession(null);
      setHasDevice(false);
      setNotice(error.message);
      return true;
    }
    if (error.code === "STAFF_SESSION_EXPIRED") {
      staffStore.clear();
      setSession(null);
      return true;
    }
    return false;
  }

  async function signOut() {
    try {
      await counterApi("/api/v1/counter/staff-session", { method: "DELETE" });
    } catch {
      // session déjà expirée ou réseau coupé : on ferme quand même côté tablette
    }
    staffStore.clear();
    setSession(null);
  }

  if (!hasDevice) {
    return (
      <ActivateScreen
        notice={notice}
        onActivated={(token) => {
          deviceStore.set(token);
          setNotice(null);
          setHasDevice(true);
        }}
      />
    );
  }
  if (!session) {
    return (
      <PinScreen
        onSession={(next) => {
          staffStore.set(next);
          setSession(next);
        }}
        onAuthError={handleAuthError}
      />
    );
  }
  return <CounterStage session={session} onAuthError={handleAuthError} onSignOut={signOut} />;
}
