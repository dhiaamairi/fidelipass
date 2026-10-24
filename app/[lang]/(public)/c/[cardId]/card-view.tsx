"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircleIcon, ExclamationTriangleIcon, GiftIcon, PhoneIcon, SparklesIcon, TicketIcon } from "@/components/icons";
import { LoyaltyCard } from "@/components/loyalty-card";
import { Alert, Button, buttonClass, Card, EmptyState, Skeleton } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { detectPlatform, remainingLabel, walletBadge, walletOrder, type CustomerCard, type Platform, type WalletKind } from "@/lib/client/card";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useLocale, useT } from "@/lib/i18n/client";
import { isStandalone, resumeTokenFromHash } from "@/lib/client/card-app";
import { CardApp } from "./card-app";
import { CardConsent } from "./card-consent";
import { CardOffers, CardReview } from "./card-offers";
import { CardEmail } from "./card-email";
import { CardReferral } from "./card-referral";
import { NfcCheckin } from "./nfc-checkin";

type State =
  | { name: "loading" }
  | { name: "ready"; card: CustomerCard }
  | { name: "error"; reason: "signed-out" | "unknown" | "other"; message: string }
  | { name: "erased" };

export function CardView({ cardId }: { cardId: string }) {
  const t = useT("public");
  const common = useT("common");
  const [state, setState] = useState<State>({ name: "loading" });
  const platform = useSyncExternalStore(noSubscribe, () => detectPlatform(navigator.userAgent), () => "other" as Platform);
  // Données supprimées depuis ce navigateur : le cookie n'existe plus, on le redit après un rechargement.
  const erasedHere = useSyncExternalStore(noSubscribe, () => wasErased(cardId), () => false);

  useEffect(() => {
    if (erasedHere) return;
    let active = true;
    const refresh = () => void loadCard(cardId).then((next) => active && setState((prev) => (prev.name === "erased" ? prev : next)));
    refresh();
    // Solde à jour quand le client revient sur la page (après un passage au comptoir) : le
    // nouveau tampon s'imprime alors sous ses yeux.
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [cardId, erasedHere]);

  if (state.name === "erased" || erasedHere) {
    return (
      <EmptyState icon={<CheckCircleIcon />} tone="success" title={t("card.erasedTitle")}>
        {t("card.erasedBody")}
      </EmptyState>
    );
  }
  if (state.name === "loading") {
    return (
      <div className="flex flex-col gap-5" role="status" aria-label={t("card.loading")}>
        <Skeleton className="h-[30rem] w-full rounded-[28px]" />
        <Skeleton className="h-14 w-full rounded-full" />
      </div>
    );
  }
  if (state.name === "error") {
    const home = (
      <Link href="/" className={`${buttonClass("secondary", "lg")} rounded-full px-7`}>
        {common("notFound.home")}
      </Link>
    );
    if (state.reason === "signed-out") {
      return (
        <EmptyState icon={<PhoneIcon />} title={t("card.signedOutTitle")} action={home}>
          {t("card.signedOutBody")}
        </EmptyState>
      );
    }
    if (state.reason === "unknown") {
      return (
        <EmptyState icon={<TicketIcon />} title={t("card.unknownTitle")} action={home}>
          {t("card.unknownBody")}
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon={<ExclamationTriangleIcon />}
        tone="danger"
        title={t("card.unavailableTitle")}
        action={
          <Button size="lg" className="rounded-full px-7" onClick={() => void loadCard(cardId).then(setState)}>
            {common("error.retry")}
          </Button>
        }
      >
        {state.message}
      </EmptyState>
    );
  }

  const { card } = state;
  return (
    <div className="flex flex-col gap-6">
      <LoyaltyCard
        merchantName={card.merchant.name}
        logoUrl={card.merchant.logoUrl}
        bannerUrl={card.program.bannerUrl}
        backdropUrl={card.program.backdropUrl}
        design={card.program.design}
        state={{ type: card.program.type, balance: card.balance, goal: card.goal }}
        rewardLabel={card.program.rewardLabel}
        firstName={card.firstName}
        qrCode={card.qrCode}
      />

      {card.rewardAvailable ? (
        <div className="flex animate-fade-up items-center gap-3 rounded-2xl bg-success-soft p-4 text-success" role="status">
          <GiftIcon className="size-7 shrink-0" />
          <p>
            <strong className="block">{card.program.rewardLabel}</strong>
            {t("card.rewardWaiting")}
          </p>
        </div>
      ) : (
        <p className="text-center text-lg font-medium">
          {remainingLabel({ balance: card.balance, goal: card.goal, type: card.program.type, rewardLabel: card.program.rewardLabel }, common)}
        </p>
      )}

      {card.program.bonuses.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-1.5" aria-label="Bonus">
          {card.program.bonuses.map((bonus) => (
            <li key={bonus} className="inline-flex items-center gap-1.5 rounded-full bg-fill px-3 py-1 text-sm font-medium">
              <SparklesIcon className="size-4 text-brand" />
              {bonus}
            </li>
          ))}
        </ul>
      )}

      {card.nfcStand && <NfcCheckin merchantName={card.merchant.name} platform={platform} />}

      {/* Carte installable sur l'écran d'accueil : manifeste lu avec le cookie (il porte le jeton de reprise). */}
      <link rel="manifest" href={`/api/v1/public/cards/${card.cardId}/manifest`} crossOrigin="use-credentials" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-title" content={card.merchant.name} />

      <WalletButtons cardId={card.cardId} kinds={walletOrder(platform, card.wallets)} hideSoon={card.push !== null} />

      <CardApp cardId={card.cardId} merchantName={card.merchant.name} platform={platform} publicKey={card.push?.publicKey ?? null} />

      {card.referral && <CardReferral referral={card.referral} merchantName={card.merchant.name} type={card.program.type} />}

      <CardOffers offers={card.offers} />

      <CardReview review={card.review} merchantName={card.merchant.name} />

      {card.emailEnabled && <CardEmail initial={card.email} />}

      <CardConsent initial={card.marketing} merchantName={card.merchant.name} />

      {card.lastMessage && (
        <Card>
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t("card.messageFrom", { merchant: card.merchant.name })}</p>
          <p className="mt-1.5">{card.lastMessage}</p>
        </Card>
      )}

      <EraseMyData
        onErased={() => {
          rememberErased(card.cardId);
          setState({ name: "erased" });
        }}
      />

      <LanguageSwitcher className="self-center" />
    </div>
  );
}

const noSubscribe = () => () => {};

// Carte ouverte depuis l'écran d'accueil de l'iPhone : ses cookies sont séparés de Safari. Le jeton
// de reprise placé après le « # » redonne le cookie, puis l'adresse redevient normale.
async function loadCard(cardId: string): Promise<State> {
  const first = await fetchCard(cardId);
  if (first.name !== "error" || first.reason !== "signed-out") return first;
  const token = resumeTokenFromHash(location.hash);
  if (!token) return first;
  try {
    await api(`/api/v1/public/cards/${encodeURIComponent(cardId)}/resume`, { method: "POST", body: { token } });
  } catch {
    return first;
  }
  if (isStandalone()) history.replaceState(history.state, "", location.pathname);
  return fetchCard(cardId);
}

async function fetchCard(cardId: string): Promise<State> {
  try {
    return { name: "ready", card: await api<CustomerCard>(`/api/v1/public/cards/${encodeURIComponent(cardId)}`) };
  } catch (error) {
    const signedOut = error instanceof ApiClientError && error.status === 401;
    const unknown = error instanceof ApiClientError && (error.status === 404 || error.status === 400);
    return { name: "error", reason: signedOut ? "signed-out" : unknown ? "unknown" : "other", message: errorText(error) };
  }
}

// Badges officiels d'Apple et de Google dans la langue de la page, celui du téléphone en premier ;
// un Wallet non configuré n'est pas proposé. Les chartes interdisent de toucher au badge : pas
// d'effet à l'appui ni d'assombrissement, et 12 px de marge entre les deux (8 px minimum).
// Sans Wallet mais avec les notifications web : la carte web suffit, pas de « bientôt ».
function WalletButtons({ cardId, kinds, hideSoon }: { cardId: string; kinds: WalletKind[]; hideSoon: boolean }) {
  const t = useT("public");
  const locale = useLocale();
  if (kinds.length === 0) {
    return hideSoon ? null : <p className="text-center text-sm text-muted">{t("card.walletSoon")}</p>;
  }
  // Contour du focus clavier calqué sur la forme du badge.
  const shapes: Record<WalletKind, string> = { apple: "rounded-[9px]", google: "rounded-full" };
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {kinds.map((kind) => {
        const badge = walletBadge(locale, kind);
        return (
          <a key={kind} href={`/api/v1/public/cards/${cardId}/${kind}`} className={`block ${shapes[kind]}`}>
            {/* Fichier SVG officiel, affiché tel quel. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={badge.src}
              width={badge.width}
              height={badge.height}
              alt={kind === "apple" ? t("card.addApple") : t("card.addGoogle")}
              className="block"
              draggable={false}
            />
          </a>
        );
      })}
    </div>
  );
}

const erasedKey = (cardId: string) => `fp-erased:${cardId}`;

function wasErased(cardId: string): boolean {
  try {
    return localStorage.getItem(erasedKey(cardId)) === "1";
  } catch {
    return false; // stockage bloqué (navigation privée) : simple confort perdu
  }
}

function rememberErased(cardId: string): void {
  try {
    localStorage.setItem(erasedKey(cardId), "1");
  } catch {
    // stockage bloqué : l'écran « Données supprimées » ne survivra pas au rechargement
  }
}

function EraseMyData({ onErased }: { onErased: () => void }) {
  const t = useT("public");
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function erase() {
    setLoading(true);
    setError(null);
    try {
      await api("/api/v1/public/me", { method: "DELETE" });
      onErased();
    } catch (caught) {
      setError(errorText(caught));
      setLoading(false);
    }
  }

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="self-center py-2 text-sm text-muted underline underline-offset-2">
        {t("card.erase")}
      </button>
    );
  }
  // Action définitive : la confirmation apparaît à l'endroit même où on l'a demandée.
  return (
    <Card className="flex animate-fade-up flex-col gap-3">
      <p className="font-semibold">{t("card.eraseConfirm")}</p>
      <p className="text-sm text-muted">{t("card.eraseBody")}</p>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)} disabled={loading}>
          {t("card.cancel")}
        </Button>
        <Button variant="danger" className="flex-1" onClick={erase} loading={loading}>
          {t("card.delete")}
        </Button>
      </div>
    </Card>
  );
}
