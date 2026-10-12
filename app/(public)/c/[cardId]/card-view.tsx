"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircleIcon, ExclamationTriangleIcon, GiftIcon, PhoneIcon, TicketIcon } from "@/components/icons";
import { LoyaltyCard } from "@/components/loyalty-card";
import { Alert, Button, buttonClass, Card, EmptyState, PRESSABLE, Skeleton } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { detectPlatform, remainingLabel, type CustomerCard, type Platform } from "@/lib/client/card";

type State =
  | { name: "loading" }
  | { name: "ready"; card: CustomerCard }
  | { name: "error"; reason: "signed-out" | "unknown" | "other"; message: string }
  | { name: "erased" };

export function CardView({ cardId }: { cardId: string }) {
  const [state, setState] = useState<State>({ name: "loading" });
  const platform = useSyncExternalStore(noSubscribe, () => detectPlatform(navigator.userAgent), () => "other" as Platform);

  useEffect(() => {
    let active = true;
    const refresh = () => void fetchCard(cardId).then((next) => active && setState((prev) => (prev.name === "erased" ? prev : next)));
    refresh();
    // Solde à jour quand le client revient sur la page (après un passage au comptoir) : le
    // nouveau tampon s'imprime alors sous ses yeux.
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [cardId]);

  if (state.name === "loading") {
    return (
      <div className="flex flex-col gap-5" role="status" aria-label="Chargement de la carte">
        <Skeleton className="h-[30rem] w-full rounded-[28px]" />
        <Skeleton className="h-14 w-full rounded-full" />
      </div>
    );
  }
  if (state.name === "erased") {
    return (
      <EmptyState icon={<CheckCircleIcon />} tone="success" title="Données supprimées">
        Votre carte n&apos;est plus active : vous pouvez la retirer de votre Wallet.
      </EmptyState>
    );
  }
  if (state.name === "error") {
    const home = (
      <Link href="/" className={`${buttonClass("secondary", "lg")} rounded-full px-7`}>
        Accueil FidéliPass
      </Link>
    );
    if (state.reason === "signed-out") {
      return (
        <EmptyState icon={<PhoneIcon />} title="Carte sur un autre téléphone" action={home}>
          Cette carte s&apos;ouvre sur le téléphone où vous vous êtes inscrit. Sur un autre téléphone, retrouvez-la depuis la page du commerce
          avec « J&apos;ai déjà une carte ».
        </EmptyState>
      );
    }
    if (state.reason === "unknown") {
      return (
        <EmptyState icon={<TicketIcon />} title="Carte introuvable" action={home}>
          Le lien est peut-être incomplet. Scannez à nouveau le QR code du commerce pour retrouver votre carte.
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon={<ExclamationTriangleIcon />}
        tone="danger"
        title="Carte indisponible"
        action={
          <Button size="lg" className="rounded-full px-7" onClick={() => void fetchCard(cardId).then(setState)}>
            Réessayer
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
        type={card.program.type}
        rewardLabel={card.program.rewardLabel}
        balance={card.balance}
        goal={card.goal}
        design={card.program.design}
        firstName={card.firstName}
        qrCode={card.qrCode}
      />

      {card.rewardAvailable ? (
        <div className="flex animate-fade-up items-center gap-3 rounded-2xl bg-success-soft p-4 text-success" role="status">
          <GiftIcon className="size-7 shrink-0" />
          <p>
            <strong className="block">{card.program.rewardLabel}</strong>
            Votre récompense vous attend : présentez votre carte au comptoir.
          </p>
        </div>
      ) : (
        <p className="text-center text-lg font-medium">
          {remainingLabel({ balance: card.balance, goal: card.goal, type: card.program.type, rewardLabel: card.program.rewardLabel })}
        </p>
      )}

      <WalletButtons cardId={card.cardId} platform={platform} />

      {card.lastMessage && (
        <Card>
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Message de {card.merchant.name}</p>
          <p className="mt-1.5">{card.lastMessage}</p>
        </Card>
      )}

      <EraseMyData onErased={() => setState({ name: "erased" })} />
    </div>
  );
}

const noSubscribe = () => () => {};

async function fetchCard(cardId: string): Promise<State> {
  try {
    return { name: "ready", card: await api<CustomerCard>(`/api/v1/public/cards/${encodeURIComponent(cardId)}`) };
  } catch (error) {
    const signedOut = error instanceof ApiClientError && error.status === 401;
    const unknown = error instanceof ApiClientError && (error.status === 404 || error.status === 400);
    return { name: "error", reason: signedOut ? "signed-out" : unknown ? "unknown" : "other", message: errorText(error) };
  }
}

// Le bouton du Wallet du téléphone passe en premier. (Avant la mise en ligne : remplacer par les
// badges officiels « Ajouter à Apple Wallet » / « Ajouter à Google Wallet », obligatoires.)
function WalletButtons({ cardId, platform }: { cardId: string; platform: Platform }) {
  const apple = (
    <a
      key="apple"
      href={`/api/v1/public/cards/${cardId}/apple`}
      className={`flex h-14 items-center justify-center rounded-full bg-black text-base font-semibold text-white dark:ring-1 dark:ring-white/25 ${PRESSABLE}`}
    >
      Ajouter à Apple Wallet
    </a>
  );
  const google = (
    <a
      key="google"
      href={`/api/v1/public/cards/${cardId}/google`}
      className={`flex h-14 items-center justify-center rounded-full bg-surface text-base font-semibold text-ink ring-1 ring-line ${PRESSABLE}`}
    >
      Ajouter à Google Wallet
    </a>
  );
  return <div className="flex flex-col gap-3">{platform === "android" ? [google, apple] : [apple, google]}</div>;
}

function EraseMyData({ onErased }: { onErased: () => void }) {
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
        Supprimer mes données
      </button>
    );
  }
  // Action définitive : la confirmation apparaît à l'endroit même où on l'a demandée.
  return (
    <Card className="flex animate-fade-up flex-col gap-3">
      <p className="font-semibold">Supprimer mes données ?</p>
      <p className="text-sm text-muted">
        Votre prénom et votre numéro seront effacés et votre carte désactivée, y compris dans votre Wallet. Vos tampons seront perdus.
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-3">
        <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)} disabled={loading}>
          Annuler
        </Button>
        <Button variant="danger" className="flex-1" onClick={erase} loading={loading}>
          Supprimer
        </Button>
      </div>
    </Card>
  );
}
