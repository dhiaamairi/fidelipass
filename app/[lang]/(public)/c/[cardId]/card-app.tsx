"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { AddSquareIcon, BellIcon, CheckCircleIcon, ShareIcon } from "@/components/icons";
import { Alert, Button } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import type { Platform } from "@/lib/client/card";
import { isStandalone, pushSupported, registerCardWorker, resumeHash, urlBase64ToUint8Array } from "@/lib/client/card-app";
import { useT } from "@/lib/i18n/client";

// Événement d'installation de Chrome sur Android (absent des types du DOM).
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

type PushState = "checking" | "off" | "on" | "denied" | "unsupported";

const noSubscribe = () => () => {};

// La carte web comme une application, sans Wallet : sur l'écran d'accueil, et avec des notifications
// gratuites (récompense prête, « presque là », offres du commerce). Sur iPhone, les notifications
// n'existent que pour une carte ouverte depuis l'écran d'accueil (iOS 16.4 et plus récent).
export function CardApp({ cardId, merchantName, platform, publicKey }: { cardId: string; merchantName: string; platform: Platform; publicKey: string | null }) {
  const t = useT("public");
  const standalone = useSyncExternalStore(noSubscribe, isStandalone, () => false);
  const supported = useSyncExternalStore(noSubscribe, () => publicKey !== null && pushSupported(), () => false);
  const [status, setStatus] = useState<Exclude<PushState, "unsupported">>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const push: PushState = supported ? status : "unsupported";

  useEffect(() => {
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!supported) return;
    let active = true;
    void registerCardWorker()
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => {
        if (!active) return;
        if (Notification.permission === "denied") return setStatus("denied");
        if (!subscription || Notification.permission !== "granted") return setStatus("off");
        setStatus("on");
        // Abonnement déjà présent : renvoyé au serveur (clés à jour, base restaurée…), sans bruit.
        void api(`/api/v1/public/cards/${cardId}/push`, { method: "POST", body: subscription.toJSON() }).catch(() => {});
      })
      .catch(() => active && setStatus("off"));
    return () => {
      active = false;
    };
  }, [cardId, supported]);

  async function enable() {
    if (!publicKey) return;
    setBusy(true);
    setError(null);
    try {
      // La demande d'autorisation part en premier, directement depuis le toucher (exigé par Safari).
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "off");
        return;
      }
      const registration = await registerCardWorker();
      // Une ancienne inscription (autre clé du serveur) empêcherait la nouvelle.
      await (await registration.pushManager.getSubscription())?.unsubscribe();
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
      await api(`/api/v1/public/cards/${cardId}/push`, { method: "POST", body: subscription.toJSON() });
      setStatus("on");
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setError(null);
    try {
      const registration = await registerCardWorker();
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await api(`/api/v1/public/cards/${cardId}/push/unsubscribe`, { method: "POST", body: { endpoint: subscription.endpoint } });
        await subscription.unsubscribe();
      }
      setStatus("off");
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }

  const iosInstall = platform === "ios" && !standalone && push === "unsupported";
  if (push === "checking") return null;
  if (push === "unsupported" && !iosInstall && !installEvent) return null;

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert>{error}</Alert>}

      {push === "off" && (
        <div className="flex flex-col gap-3 rounded-2xl bg-brand-soft p-4">
          <p className="flex items-start gap-3">
            <BellIcon className="mt-0.5 size-6 shrink-0 text-brand" />
            <span>
              <strong className="block">{t("card.app.notifyTitle")}</strong>
              {t("card.app.notifyBody", { merchant: merchantName })}
            </span>
          </p>
          <Button size="lg" className="rounded-full" onClick={enable} loading={busy}>
            {t("card.app.notifyButton")}
          </Button>
        </div>
      )}

      {push === "on" && (
        <p className="flex items-center gap-3 rounded-2xl bg-success-soft p-4 text-success" role="status">
          <CheckCircleIcon className="size-6 shrink-0" />
          <span className="flex-1">{t("card.app.notifyOn")}</span>
          <button type="button" onClick={disable} disabled={busy} className="text-sm text-muted underline underline-offset-2">
            {t("card.app.notifyOff")}
          </button>
        </p>
      )}

      {push === "denied" && <p className="rounded-2xl bg-fill p-4 text-sm">{t("card.app.notifyDenied")}</p>}

      {iosInstall && <IosInstall cardId={cardId} />}

      {installEvent && !standalone && (
        <Button size="lg" variant="secondary" className="rounded-full" onClick={install}>
          <AddSquareIcon className="size-6" />
          {t("card.app.installButton")}
        </Button>
      )}
    </div>
  );
}

// iPhone : « Partager » puis « Sur l'écran d'accueil ». Pendant que les étapes sont ouvertes, l'adresse
// porte le jeton de reprise après le « # » : la carte posée sur l'écran d'accueil retrouvera son
// cookie (séparé de celui de Safari). Les étapes refermées, l'adresse redevient normale.
function IosInstall({ cardId }: { cardId: string }) {
  const t = useT("public");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void api<{ token: string }>(`/api/v1/public/cards/${cardId}/resume-link`, { method: "POST" })
      .then(({ token }) => active && history.replaceState(history.state, "", `${location.pathname}${resumeHash(token)}`))
      .catch(() => {}); // sans jeton, la carte de l'écran d'accueil proposera « J'ai déjà une carte »
    return () => {
      active = false;
      history.replaceState(history.state, "", location.pathname);
    };
  }, [cardId, open]);

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-brand-soft p-4">
      <p className="flex items-start gap-3">
        <BellIcon className="mt-0.5 size-6 shrink-0 text-brand" />
        <span>
          <strong className="block">{t("card.app.iosTitle")}</strong>
          {t("card.app.iosBody")}
        </span>
      </p>
      {open ? (
        <ol className="flex animate-fade-up flex-col gap-2.5 text-sm">
          <li className="flex items-center gap-3">
            <ShareIcon className="size-6 shrink-0 text-brand" />
            {t("card.app.iosStep1")}
          </li>
          <li className="flex items-center gap-3">
            <AddSquareIcon className="size-6 shrink-0 text-brand" />
            {t("card.app.iosStep2")}
          </li>
          <li className="flex items-center gap-3">
            <BellIcon className="size-6 shrink-0 text-brand" />
            {t("card.app.iosStep3")}
          </li>
        </ol>
      ) : (
        <Button size="lg" className="rounded-full" onClick={() => setOpen(true)}>
          {t("card.app.iosShow")}
        </Button>
      )}
    </div>
  );
}
