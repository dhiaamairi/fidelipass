"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { DeleteLeftIcon } from "@/components/icons";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Spinner } from "@/components/ui";
import { ApiClientError, errorText, formatDelay } from "@/lib/client/api";
import { counterApi, type StaffSession } from "@/lib/client/counter";
import { haptic } from "@/lib/client/haptics";
import { useT } from "@/lib/i18n/client";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

// Pavé numérique façon écran de verrouillage : touches rondes qui s'éclairent dès l'appui, points
// qui se remplissent, et secousse quand le code est refusé. Chaque employé a son PIN à 4 chiffres
// (il signe ainsi ses opérations).
export function PinScreen({ onSession, onAuthError }: { onSession: (session: StaffSession) => void; onAuthError: (error: unknown) => boolean }) {
  const t = useT("counter");
  const common = useT("common");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refusals, setRefusals] = useState(0); // relance la secousse à chaque refus

  async function submit(value: string) {
    setLoading(true);
    setError(null);
    try {
      onSession(await counterApi<StaffSession>("/api/v1/counter/staff-session", { method: "POST", body: { pin: value } }));
    } catch (caught) {
      if (onAuthError(caught)) return;
      haptic("error");
      setRefusals((n) => n + 1);
      setPin("");
      setLoading(false);
      if (caught instanceof ApiClientError && caught.code === "INVALID_PIN" && caught.details.attemptsLeft !== undefined) {
        const left = caught.details.attemptsLeft;
        setError(t("pin.refused", { message: caught.message, attempts: left > 1 ? t("pin.attemptsLeft", { count: left }) : t("pin.lastAttempt") }));
      } else if (caught instanceof ApiClientError && caught.code === "DEVICE_LOCKED" && caught.details.retryAfter) {
        setError(common("api.retryIn", { message: caught.message, delay: formatDelay(caught.details.retryAfter, common) }));
      } else {
        setError(errorText(caught));
      }
    }
  }

  function press(key: string) {
    if (loading) return;
    if (key === "delete") return setPin((p) => p.slice(0, -1));
    if (pin.length >= 4) return;
    const next = pin + key;
    setPin(next);
    if (next.length === 4) void submit(next);
  }

  // Clavier physique (tablette avec clavier, ordinateur de caisse).
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (/^\d$/.test(event.key)) press(event.key);
    else if (event.key === "Backspace") press("delete");
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  // Touche : s'éclaire instantanément à l'appui, s'éteint en douceur au relâchement.
  const key = "flex size-[4.75rem] items-center justify-center rounded-full text-3xl tabular-nums transition-colors duration-300 select-none active:duration-0 disabled:opacity-40";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <div className="text-center">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t("brand")}</p>
        <h1 className="mt-2 text-2xl font-semibold">{t("pin.title")}</h1>
      </div>

      <div key={refusals} className={`flex gap-5 ${refusals > 0 ? "animate-shake" : ""}`} role="img" aria-label={t("pin.typed", { n: pin.length })}>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`size-3.5 rounded-full border-[1.5px] transition-colors duration-100 ${
              i < pin.length ? "border-ink bg-ink" : error ? "border-danger" : "border-ink/60"
            }`}
          />
        ))}
      </div>

      <div className="flex min-h-10 max-w-xs items-center justify-center text-center text-sm" aria-live="polite">
        {loading ? <Spinner className="size-5 text-muted" /> : error && <span className="text-danger">{error}</span>}
      </div>

      <div className="grid grid-cols-3 gap-x-7 gap-y-4">
        {DIGITS.map((digit) => (
          <button key={digit} type="button" onClick={() => press(digit)} disabled={loading} className={`${key} bg-fill active:bg-fill-strong`}>
            {digit}
          </button>
        ))}
        <span aria-hidden />
        <button type="button" onClick={() => press("0")} disabled={loading} className={`${key} bg-fill active:bg-fill-strong`}>
          0
        </button>
        <button type="button" onClick={() => press("delete")} disabled={loading || pin.length === 0} aria-label={t("pin.delete")} className={`${key} text-ink active:opacity-50`}>
          <DeleteLeftIcon className="size-7" />
        </button>
      </div>

      <LanguageSwitcher />
    </main>
  );
}
