"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ChevronDownIcon, GiftIcon, NfcIcon, PersonPlusIcon, PhoneIcon, QrCodeIcon } from "@/components/icons";
import { Sheet } from "@/components/sheet";
import { PRESSABLE } from "@/components/ui";
import { parseCardCode, type CounterMethod, type StaffSession } from "@/lib/client/counter";
import { haptic } from "@/lib/client/haptics";
import { counterTagAction, nfcWriteInProgress } from "@/lib/client/nfc";
import { useT } from "@/lib/i18n/client";
import { parseGiftScan } from "@/lib/loyalty/gift-code";
import { CameraScanner } from "./camera-scanner";
import { CardPanel } from "./card-panel";
import { CounterQrPanel } from "./counter-qr-panel";
import { EnrollPanel } from "./enroll-panel";
import { GiftCardPanel } from "./gift-card-panel";
import { GiftSalePanel } from "./gift-sale-panel";
import { PhoneSearchPanel } from "./phone-search-panel";
import { RequestsTray } from "./requests-tray";
import { useCheckinRequests } from "./use-checkin-requests";
import { useGiftSettings } from "./use-gift-settings";
import { useNfcReader, type NfcReaderState } from "./use-nfc-reader";
import { useNfcStand } from "./use-nfc-stand";
import { useOfflineSync } from "./use-offline-sync";

type SheetContent =
  | { kind: "phone" }
  | { kind: "enroll" }
  | { kind: "qr" }
  | { kind: "card"; cardToken: string; method: CounterMethod; notice?: string }
  | { kind: "gifts" }
  | { kind: "gift"; code: string };

const TOAST_MS = 4000;

// Écran du comptoir : la caméra occupe tout l'écran, prête à lire une carte (QR, douchette, ou carte
// NFC approchée de la tablette). Chaque tâche (carte du client, recherche, inscription) monte dans
// une feuille au-dessus ; on la referme d'un geste vers le bas et la caméra reprend.
export function CounterStage({
  session,
  onAuthError,
  onSignOut,
}: {
  session: StaffSession;
  onAuthError: (error: unknown) => boolean;
  onSignOut: () => void;
}) {
  const t = useT("counter");
  const [sheet, setSheet] = useState<SheetContent | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameraOff, setCameraOff] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const offline = useOfflineSync(onAuthError);
  const checkins = useCheckinRequests(offline, onAuthError);
  const [standVersion, setStandVersion] = useState(0);
  const hasStand = useNfcStand(standVersion);
  const [giftVersion, setGiftVersion] = useState(0);
  const gifts = useGiftSettings(giftVersion);
  const showGifts = gifts !== null && (gifts.sell || gifts.redeemable);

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

  function openCard(raw: string, method: "scan" | "scanner_usb" | "nfc") {
    const now = Date.now();
    // Carte cadeau (« fg:<code> », ou l'adresse de sa page) : sa propre feuille.
    const giftCode = method === "nfc" ? null : parseGiftScan(raw);
    if (giftCode) {
      if (method === "scan" && lastClosed.current?.token === giftCode && now - lastClosed.current.at < 3000) return;
      haptic("tap");
      setScanError(null);
      setSheet({ kind: "gift", code: giftCode });
      return;
    }
    const cardToken = parseCardCode(raw);
    if (!cardToken) {
      // Le même QR étranger reste devant la caméra : un seul avertissement, pas une rafale.
      if (lastInvalid.current?.data === raw && now - lastInvalid.current.at < 3000) return;
      lastInvalid.current = { data: raw, at: now };
      haptic("error");
      setScanError(t("stage.notACard"));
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
    if (sheet && sheet.kind !== "card" && sheet.kind !== "gift") return;
    const now = performance.now();
    if (now - buffer.last > 100) buffer.text = "";
    buffer.last = now;
    if (event.key === "Enter") {
      if (buffer.text.length >= 13) openCard(buffer.text, "scanner_usb"); // « fg:<code> » : 13 caractères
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

  // Carte ou porte-clés NFC : comme la douchette, une nouvelle carte remplace celle affichée ;
  // ignorée pendant une recherche, une inscription, ou l'écriture d'une carte NFC. Un téléphone posé
  // sur la tablette ne se lit pas (rien de lisible) : il va sur l'autocollant, juste en dessous.
  const nfc = useNfcReader((texts) => {
    if (nfcWriteInProgress() || (sheet && sheet.kind !== "card")) return;
    const action = counterTagAction(texts);
    if (action.kind === "card") return openCard(action.code, "nfc");
    if (action.kind === "ignore") return;
    haptic("error");
    setScanError(t(action.reason === "notACard" ? "nfc.notACard" : action.reason === "unreadable" && hasStand ? "nfc.phoneToSticker" : "nfc.blank"));
  });
  const nfcHelp = nfc.state === "denied" ? t("nfc.deniedHelp") : nfc.state === "disabled" ? t("nfc.disabledHelp") : null;
  const nfcOn = nfc.state === "on";

  return (
    <div className="fixed inset-0 overflow-hidden bg-black text-white">
      <CameraScanner paused={sheet !== null} onDecode={(data) => sheet === null && openCard(data, "scan")} onUnavailable={() => setCameraOff(true)} />

      <header className="material-dark absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-white/60 uppercase">{t("stage.label")}</p>
          <p className="truncate font-semibold">{session.staff.name}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {nfc.state !== "unsupported" && <NfcPill state={nfc.state} onStart={nfc.start} />}
          <button type="button" onClick={onSignOut} className={`h-9 shrink-0 rounded-full bg-white/15 px-4 text-sm font-semibold hover:bg-white/25 ${PRESSABLE}`}>
            <span className="sm:hidden">{t("stage.switch")}</span>
            <span className="hidden sm:inline">{t("stage.switchStaff")}</span>
          </button>
        </div>
      </header>

      <div className="absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] z-10 mx-auto flex max-h-[50dvh] max-w-md flex-col gap-2 overflow-y-auto px-4">
        {(!offline.online || offline.pending > 0) && (
          <p role="status" className="rounded-2xl bg-warning px-4 py-2.5 text-center text-sm font-semibold text-black">
            {offline.online ? t("stage.statusSending") : t("stage.statusOffline")}
            {" — "}
            {offline.pending > 0 ? t("stage.pending", { count: offline.pending }) : t("stage.scanOnly")}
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
        <p key={scanError ?? nfcHelp ?? "hint"} aria-live="polite" className={`mb-3 animate-fade-in text-center text-sm ${scanError || nfcHelp ? "font-semibold text-warning" : "text-white/75"}`}>
          {scanError ??
            nfcHelp ??
            (!offline.online
              ? t(cameraOff ? "stage.hintOfflineCameraOff" : "stage.hintOffline")
              : cameraOff
                ? t(nfcOn ? "nfc.hintCameraOff" : "stage.hintCameraOff")
                : t(nfcOn ? "nfc.hint" : "stage.hint"))}
        </p>
        <div className={`mx-auto grid gap-3 ${showGifts ? "max-w-xl grid-cols-2 sm:grid-cols-4" : "max-w-md grid-cols-3"}`}>
          <button
            type="button"
            onClick={() => setSheet({ kind: "qr" })}
            disabled={!offline.online}
            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/15 text-sm font-semibold hover:bg-white/25 disabled:opacity-40 ${PRESSABLE}`}
          >
            <QrCodeIcon className="size-6" />
            {t("stage.qrButton")}
          </button>
          <button
            type="button"
            onClick={() => setSheet({ kind: "phone" })}
            disabled={!offline.online}
            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/15 text-sm font-semibold hover:bg-white/25 disabled:opacity-40 ${PRESSABLE}`}
          >
            <PhoneIcon className="size-6" />
            {t("stage.byPhone")}
          </button>
          <button
            type="button"
            onClick={() => setSheet({ kind: "enroll" })}
            disabled={!offline.online}
            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/15 text-sm font-semibold hover:bg-white/25 disabled:opacity-40 ${PRESSABLE}`}
          >
            <PersonPlusIcon className="size-6" />
            {t("stage.newCustomer")}
          </button>
          {showGifts && (
            <button
              type="button"
              onClick={() => setSheet({ kind: "gifts" })}
              disabled={!offline.online}
              className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white/15 text-sm font-semibold hover:bg-white/25 disabled:opacity-40 ${PRESSABLE}`}
            >
              <GiftIcon className="size-6" />
              {t("stage.giftButton")}
            </button>
          )}
        </div>
        {hasStand && offline.online && (
          <p className="mx-auto mt-3 flex w-fit max-w-xl items-center justify-center gap-2 rounded-full bg-white/15 px-4 py-2 text-center text-sm font-semibold text-balance">
            <ChevronDownIcon className="size-4 shrink-0 motion-safe:animate-bounce" />
            <NfcIcon className="size-5 shrink-0" />
            {t("stage.phoneToSticker")}
            <ChevronDownIcon className="size-4 shrink-0 motion-safe:animate-bounce" />
          </p>
        )}
      </footer>

      {sheet && (
        <Sheet
          label={t(`stage.sheets.${sheet.kind}`)}
          onClosed={() => {
            if (sheet.kind === "card") lastClosed.current = { token: sheet.cardToken, at: Date.now() };
            if (sheet.kind === "gift") lastClosed.current = { token: sheet.code, at: Date.now() };
            if (sheet.kind === "qr") setStandVersion((version) => version + 1); // présentoir peut-être créé
            if (sheet.kind === "gifts" || sheet.kind === "gift") setGiftVersion((version) => version + 1); // carte peut-être vendue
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
          {sheet.kind === "gifts" && gifts && (
            <GiftSalePanel settings={gifts} online={offline.online} onOpen={(code) => setSheet({ kind: "gift", code })} onAuthError={onAuthError} />
          )}
          {sheet.kind === "gift" && <GiftCardPanel key={sheet.code} session={session} code={sheet.code} online={offline.online} onAuthError={onAuthError} />}
        </Sheet>
      )}
    </div>
  );
}

// État du lecteur NFC dans l'en-tête : prêt, ou un bouton pour l'activer (le navigateur demande
// l'accès au premier geste).
function NfcPill({ state, onStart }: { state: Exclude<NfcReaderState, "unsupported">; onStart: () => void }) {
  const t = useT("counter");
  const ready = state === "on";
  return (
    <button
      type="button"
      onClick={onStart}
      disabled={ready || state === "starting"}
      aria-live="polite"
      className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${ready ? "bg-success/25 text-white" : state === "off" || state === "starting" ? "bg-white/15 hover:bg-white/25" : "bg-warning text-black"} ${PRESSABLE}`}
    >
      <NfcIcon className="size-4" />
      {t(`nfc.pill.${state}`)}
    </button>
  );
}
