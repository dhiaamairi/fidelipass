"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { SheetHeader } from "@/components/sheet";
import { Alert, Skeleton } from "@/components/ui";
import { QrCode } from "@/components/loyalty-card";
import { ApiClientError, errorText } from "@/lib/client/api";
import { counterApi, type CounterQrResponse } from "@/lib/client/counter";
import { isNetworkError } from "@/lib/client/offline";
import { useT } from "@/lib/i18n/client";
import { NfcStandSection } from "./nfc-stand-section";

const noSubscribe = () => () => {};

// Tout ce que le client fait avec son téléphone, au même endroit (offre Pro) : le QR qu'il scanne
// avec l'appareil photo, et en dessous le présentoir NFC qu'il peut toucher. Le QR change toutes
// les 30 s : une photo partagée ne sert plus. La tablette en redemande un à chaque créneau.
export function CounterQrPanel({ onAuthError, children }: { onAuthError: (error: unknown) => boolean; children?: React.ReactNode }) {
  const t = useT("counter");
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const [qr, setQr] = useState<CounterQrResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const onError = useEffectEvent((caught: unknown) => {
    if (onAuthError(caught)) return;
    if (caught instanceof ApiClientError && caught.code === "PLAN_UPGRADE_REQUIRED") {
      setError(t("qr.proOnly"));
    } else if (isNetworkError(caught)) {
      setError(t("qr.offline"));
    } else {
      setError(errorText(caught));
    }
  });

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load() {
      try {
        const next = await counterApi<CounterQrResponse>("/api/v1/counter/checkin-qr");
        if (!active) return;
        setQr(next);
        setError(null);
        // Nouveau QR au début du créneau suivant (le précédent reste accepté quelques secondes).
        timer = setTimeout(load, Math.max(1000, new Date(next.expiresAt).getTime() - Date.now() + 200));
      } catch (caught) {
        if (!active) return;
        onError(caught);
        timer = setTimeout(load, 10_000);
      }
    }
    void load();
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, []);

  const remaining = qr ? Math.max(0, Math.ceil((new Date(qr.expiresAt).getTime() - now) / 1000)) : 0;
  return (
    <>
      <SheetHeader title={t("qr.title")} subtitle={qr?.merchantName} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
        <div className="mx-auto flex max-w-sm flex-col items-center gap-4 text-center">
          {error ? (
            <Alert tone="warning">{error}</Alert>
          ) : !qr || (!qr.url && !origin) ? (
            <Skeleton className="aspect-square w-full max-w-72 rounded-2xl" />
          ) : (
            <>
              <div className="w-full max-w-72">
                <QrCode value={qr.url ?? `${origin}${qr.path}`} label={t("qr.label")} />
              </div>
              <div className="h-1.5 w-full max-w-72 overflow-hidden rounded-full bg-fill" aria-hidden>
                <div className="h-full rounded-full bg-brand transition-[width] duration-1000 ease-linear" style={{ width: `${(remaining / 30) * 100}%` }} />
              </div>
              <p className="text-lg font-semibold">{t("qr.scan")}</p>
              <p className="text-sm text-muted">{t("qr.help", { seconds: remaining })}</p>
            </>
          )}
          {qr && !error && <NfcStandSection onAuthError={onAuthError} />}
        </div>
        {children && <div className="mx-auto mt-6 max-w-md">{children}</div>}
      </div>
    </>
  );
}
