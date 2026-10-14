"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { PersonPlusIcon, PhoneIcon, QrCodeIcon } from "@/components/icons";
import { Sheet } from "@/components/sheet";
import { PRESSABLE } from "@/components/ui";
import { parseCardCode, type CounterMethod, type StaffSession } from "@/lib/client/counter";
import { haptic } from "@/lib/client/haptics";
import { CameraScanner } from "./camera-scanner";
import { CardPanel } from "./card-panel";
import { CounterQrPanel } from "./counter-qr-panel";
import { EnrollPanel } from "./enroll-panel";
import { PhoneSearchPanel } from "./phone-search-panel";
import { RequestsTray } from "./requests-tray";
import { useCheckinRequests } from "./use-checkin-requests";
import { useOfflineSync } from "./use-offline-sync";

type SheetContent =
  | { kind: "phone" }
  | { kind: "enroll" }
  | { kind: "qr" }
  | { kind: "card"; cardToken: string; method: CounterMethod; notice?: string };

const SHEET_LABELS: Record<SheetContent["kind"], string> = {
  phone: "Retrouver un client",
  enroll: "Nouveau client",
  qr: "QR code client",
  card: "Carte du client",
};
const TOAST_MS = 4000;

// Écran du comptoir : la caméra occupe tout l'écran, prête à lire une carte. Chaque tâche (carte
// du client, recherche, inscription) monte dans une feuille au-dessus ; on la referme d'un geste
// vers le bas et la caméra reprend.
export function CounterStage({
  session,
  onAuthError,
  onSignOut,
}: {
  session: StaffSession;
  onAuthError: (error: unknown) => boolean;
  onSignOut: () => void;
}) {
  const [sheet, setSheet] = useState<SheetContent | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameraOff, setCameraOff] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const offline = useOfflineSync(onAuthError);
  const checkins = useCheckinRequests(offline, onAuthError);

  // Message bref après une demande traitée ou un envoi hors ligne, puis il s'efface.
  const shownToast = toast ?? offline.notice;
  const clearToast = useEffectEvent(() => {
    setToast(null);
    offline.dismissNotice();
  });
  useEffect(() => {
    if (!shownToast) return;
    const timer = setTimeout(() => clearToast(), TOAST_MS);
    return () => clearTimeout(timer);
  }, [shownToast]);

  function requestDone(id: string, message: string | null) {
    checkins.remove(id);
    if (message) setToast(message);
  }
  const tray = <RequestsTray requests={checkins.requests} onDone={requestDone} onAuthError={onAuthError} />;
  const lastClosed = useRef<{ token: string; at: number } | null>(null);
  const lastInvalid = useRef<{ data: string; at: number } | null>(null);

  function openCard(raw: string, method: "scan" | "scanner_usb") {
    const now = Date.now();
    const cardToken = parseCardCode(raw);
    if (!cardToken) {
      // Le même QR étranger reste devant la caméra : un seul avertissement, pas une rafale.
      if (lastInvalid.current?.data === raw && now - lastInvalid.current.at < 3000) return;
      lastInvalid.current = { data: raw, at: now };
      haptic("error");
      setScanError("Ce QR code n'est pas une carte de fidélité.");
      return;
    }
    // La carte que l'on vient de refermer est sans doute encore devant la caméra.
    if (method === "scan" && lastClosed.current?.token === cardToken && now - lastClosed.current.at < 3000) return;
    haptic("tap");
    setScanError(null);
    setSheet({ kind: "card", cardToken, method });
  }

  // Douchette USB ou Bluetooth : elle « tape » le contenu du QR puis Entrée, très vite. Une
  // nouvelle carte remplace celle affichée ; on ignore la frappe dans un champ.
  const onKey = useEffectEvent((event: KeyboardEvent, buffer: { text: string; last: number }) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    if (sheet && sheet.kind !== "card") return;
    const now = performance.now();
    if (now - buffer.last > 100) buffer.text = "";
    buffer.last = now;
    if (event.key === "Enter") {
      if (buffer.text.length >= 16) openCard(buffer.text, "scanner_usb");
      buffer.text = "";
    } else if (event.key.length === 1) {
      buffer.text += event.key;
    }
  });
  useEffect(() => {
    const buffer = { text: "", last: 0 };
    const listener = (event: KeyboardEvent) => onKey(event, buffer);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <div className="fixed inset-0 overflow-hidden bg-black text-white">
      <CameraScanner paused={sheet !== null} onDecode={(data) => sheet === null && openCard(data, "scan")} onUnavailable={() => setCameraOff(true)} />

      <header className="material-dark absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-white/60 uppercase">Comptoir</p>
          <p className="truncate font-semibold">{session.staff.name}</p>
        </div>
        <button type="button" onClick={onSignOut} className={`h-9 shrink-0 rounded-full bg-white/15 px-4 text-sm font-semibold hover:bg-white/25 ${PRESSABLE}`}>
          <span className="sm:hidden">Changer</span>
          <span className="hidden sm:inline">Changer d&apos;employé</span>
        </button>
      </header>

      <div className="absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] z-10 mx-auto flex max-h-[50dvh] max-w-md flex-col gap-2 overflow-y-auto px-4">
        {(!offline.online || offline.pending > 0) && (
          <p role="status" className="rounded-2xl bg-warning px-4 py-2.5 text-center text-sm font-semibold text-black">
            {offline.online ? "Envoi en cours" : "Hors ligne"}
            {offline.pending > 0 ? ` — ${offline.pending} opération${offline.pending > 1 ? "s" : ""} en attente` : " — scan de la carte seulement"}
          </p>
        )}
        {shownToast && (
          <p key={shownToast} role="status" className="animate-fade-up rounded-2xl bg-white px-4 py-2.5 text-center text-sm font-semibold text-black">
            {shownToast}
          </p>
        )}
        {sheet === null && tray}
      </div>

      <footer className="material-dark absolute inset-x-0 bottom-0 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p key={scanError ?? "hint"} aria-live="polite" className={`mb-3 animate-fade-in text-center text-sm ${scanError ? "font-semibold text-warning" : "text-white/75"}`}>
          {scanError ??
            (!offline.online
              ? `Hors ligne : scannez la carte (${cameraOff ? "douchette" : "caméra ou douchette"}), le tampon partira au retour du réseau`
              : cameraOff
                ? "Douchette, ou recherche par téléphone"
                : "Présentez le QR code de la carte devant la caméra")}
        </p>
        <div className="mx-auto grid max-w-md grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setSheet({ kind: "qr" })}
            disabled={!offline.online}
            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/15 text-sm font-semibold hover:bg-white/25 disabled:opacity-40 ${PRESSABLE}`}
          >
            <QrCodeIcon className="size-6" />
            QR client
          </button>
          <button
            type="button"
            onClick={() => setSheet({ kind: "phone" })}
            disabled={!offline.online}
            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/15 text-sm font-semibold hover:bg-white/25 disabled:opacity-40 ${PRESSABLE}`}
          >
            <PhoneIcon className="size-6" />
            Par téléphone
          </button>
          <button
            type="button"
            onClick={() => setSheet({ kind: "enroll" })}
            disabled={!offline.online}
            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/15 text-sm font-semibold hover:bg-white/25 disabled:opacity-40 ${PRESSABLE}`}
          >
            <PersonPlusIcon className="size-6" />
            Nouveau client
          </button>
        </div>
      </footer>

      {sheet && (
        <Sheet
          label={SHEET_LABELS[sheet.kind]}
          onClosed={() => {
            if (sheet.kind === "card") lastClosed.current = { token: sheet.cardToken, at: Date.now() };
            setSheet(null);
          }}
        >
          {sheet.kind === "phone" && (
            <PhoneSearchPanel
              onFound={(cardToken) => setSheet({ kind: "card", cardToken, method: "phone" })}
              onEnroll={() => setSheet({ kind: "enroll" })}
              onAuthError={onAuthError}
            />
          )}
          {sheet.kind === "enroll" && (
            <EnrollPanel onCreated={(cardToken, notice) => setSheet({ kind: "card", cardToken, method: "phone", notice })} onAuthError={onAuthError} />
          )}
          {sheet.kind === "qr" && <CounterQrPanel onAuthError={onAuthError}>{tray}</CounterQrPanel>}
          {sheet.kind === "card" && (
            <CardPanel
              key={sheet.cardToken}
              session={session}
              cardToken={sheet.cardToken}
              method={sheet.method}
              notice={sheet.notice}
              offline={offline}
              onAuthError={onAuthError}
            />
          )}
        </Sheet>
      )}
    </div>
  );
}
