"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { Alert, Spinner } from "@/components/ui";
import { ApiClientError, errorText, formatDelay } from "@/lib/client/api";
import { counterApi, type StaffSession } from "@/lib/client/counter";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"] as const;

// Pavé numérique : chaque employé a son PIN à 4 chiffres (il signe ainsi ses opérations).
export function PinScreen({ onSession, onAuthError }: { onSession: (session: StaffSession) => void; onAuthError: (error: unknown) => boolean }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(value: string) {
    setLoading(true);
    setError(null);
    try {
      onSession(await counterApi<StaffSession>("/api/v1/counter/staff-session", { method: "POST", body: { pin: value } }));
    } catch (caught) {
      if (onAuthError(caught)) return;
      setPin("");
      setLoading(false);
      if (caught instanceof ApiClientError && caught.code === "INVALID_PIN" && caught.details.attemptsLeft !== undefined) {
        const left = caught.details.attemptsLeft;
        setError(`${caught.message}. ${left > 1 ? `${left} essais restants` : "Dernier essai avant blocage"}.`);
      } else if (caught instanceof ApiClientError && caught.code === "DEVICE_LOCKED" && caught.details.retryAfter) {
        setError(`${caught.message} (réessayez dans ${formatDelay(caught.details.retryAfter)}).`);
      } else {
        setError(errorText(caught));
      }
    }
  }

  function press(key: (typeof KEYS)[number]) {
    if (loading || key === "") return;
    if (key === "⌫") return setPin((p) => p.slice(0, -1));
    if (pin.length >= 4) return;
    const next = pin + key;
    setPin(next);
    if (next.length === 4) void submit(next);
  }

  // Clavier physique (tablette avec clavier, ordinateur de caisse).
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (/^\d$/.test(event.key)) press(event.key as (typeof KEYS)[number]);
    else if (event.key === "Backspace") press("⌫");
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-8">
      <div className="text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">FidéliPass · Comptoir</p>
        <h1 className="mt-2 text-2xl font-bold">Votre code PIN</h1>
      </div>
      <div className="flex justify-center gap-4" aria-label={`${pin.length} chiffres saisis sur 4`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`size-5 rounded-full border-2 border-brand ${i < pin.length ? "bg-brand" : ""}`} />
        ))}
      </div>
      <div className="flex min-h-16 items-center justify-center">
        {loading ? <Spinner className="size-6 text-brand" /> : error && <Alert>{error}</Alert>}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {KEYS.map((key, i) =>
          key === "" ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => press(key)}
              disabled={loading}
              aria-label={key === "⌫" ? "Effacer" : key}
              className="h-16 rounded-2xl border border-line bg-surface text-2xl font-semibold text-ink active:bg-brand-soft disabled:opacity-50"
            >
              {key}
            </button>
          ),
        )}
      </div>
    </main>
  );
}
