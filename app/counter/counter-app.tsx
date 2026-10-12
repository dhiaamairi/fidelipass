"use client";

import { useState, useSyncExternalStore } from "react";
import { Button, PageSpinner } from "@/components/ui";
import { counterApi, deviceStore, staffStore, type CounterMethod, type StaffSession } from "@/lib/client/counter";
import { ApiClientError } from "@/lib/client/api";
import { ActivateScreen } from "./activate-screen";
import { CardScreen } from "./card-screen";
import { EnrollScreen } from "./enroll-screen";
import { PhoneSearchScreen } from "./phone-search-screen";
import { PinScreen } from "./pin-screen";
import { ScanScreen } from "./scan-screen";

export type Screen =
  | { name: "scan" }
  | { name: "phone" }
  | { name: "enroll" }
  | { name: "card"; cardToken: string; method: CounterMethod; notice?: string };

const noSubscribe = () => () => {};

// Les jetons sont dans le stockage du navigateur : rien à afficher avant d'être côté client.
export function CounterApp() {
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  return mounted ? <CounterRoot /> : <PageSpinner />;
}

function CounterRoot() {
  const [hasDevice, setHasDevice] = useState(() => deviceStore.get() !== null);
  const [session, setSession] = useState<StaffSession | null>(() => staffStore.get());
  const [screen, setScreen] = useState<Screen>({ name: "scan" });
  const [notice, setNotice] = useState<string | null>(null);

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
      setScreen({ name: "scan" });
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
    setScreen({ name: "scan" });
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

  const common = { session, onAuthError: handleAuthError, navigate: setScreen };
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">Comptoir</p>
          <p className="font-semibold">{session.staff.name}</p>
        </div>
        <Button variant="secondary" onClick={signOut}>
          Changer d&apos;employé
        </Button>
      </header>
      <main className="flex flex-1 flex-col gap-4 p-4">
        {screen.name === "scan" && <ScanScreen {...common} />}
        {screen.name === "phone" && <PhoneSearchScreen {...common} />}
        {screen.name === "enroll" && <EnrollScreen {...common} />}
        {screen.name === "card" && (
          <CardScreen key={screen.cardToken} {...common} cardToken={screen.cardToken} method={screen.method} notice={screen.notice} />
        )}
      </main>
    </div>
  );
}

export type ScreenProps = {
  session: StaffSession;
  onAuthError: (error: unknown) => boolean;
  navigate: (screen: Screen) => void;
};
