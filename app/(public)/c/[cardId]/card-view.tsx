"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { LoyaltyCard } from "@/components/loyalty-card";
import { Alert, Button, Card, PageSpinner } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { detectPlatform, remainingLabel, type CustomerCard, type Platform } from "@/lib/client/card";

type State =
  | { name: "loading" }
  | { name: "ready"; card: CustomerCard }
  | { name: "error"; message: string; signedOut: boolean }
  | { name: "erased" };

export function CardView({ cardId }: { cardId: string }) {
  const [state, setState] = useState<State>({ name: "loading" });
  const platform = useSyncExternalStore(noSubscribe, () => detectPlatform(navigator.userAgent), () => "other" as Platform);

  useEffect(() => {
    let active = true;
    const refresh = () => void fetchCard(cardId).then((next) => active && setState((prev) => (prev.name === "erased" ? prev : next)));
    refresh();
    // Solde à jour quand le client revient sur la page (après un passage au comptoir).
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [cardId]);

  if (state.name === "loading") return <PageSpinner />;
  if (state.name === "erased") {
    return (
      <Alert tone="success">
        Vos données ont été supprimées. Votre carte n&apos;est plus active ; vous pouvez la retirer de votre Wallet.
      </Alert>
    );
  }
  if (state.name === "error") {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone={state.signedOut ? "info" : "danger"}>{state.message}</Alert>
        <Link href="/" className="text-center text-sm text-brand underline">
          Accueil FidéliPass
        </Link>
      </div>
    );
  }

  const { card } = state;
  return (
    <div className="flex flex-col gap-5">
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

      <Alert tone={card.rewardAvailable ? "success" : "info"}>
        {remainingLabel({ balance: card.balance, goal: card.goal, type: card.program.type, rewardLabel: card.program.rewardLabel })}
      </Alert>

      <WalletButtons cardId={card.cardId} platform={platform} />

      {card.lastMessage && (
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Message de {card.merchant.name}</p>
          <p className="mt-1">{card.lastMessage}</p>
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
    return {
      name: "error",
      signedOut,
      message: signedOut
        ? "Cette carte s'ouvre sur le téléphone où vous vous êtes inscrit. Sur un autre téléphone, retrouvez-la depuis la page du commerce avec « J'ai déjà une carte »."
        : unknown
          ? "Carte introuvable."
          : errorText(error),
    };
  }
}

// Le bouton du Wallet du téléphone passe en premier. (Avant la mise en ligne : remplacer par les
// badges officiels « Ajouter à Apple Wallet » / « Ajouter à Google Wallet », obligatoires.)
function WalletButtons({ cardId, platform }: { cardId: string; platform: Platform }) {
  const apple = (
    <a key="apple" href={`/api/v1/public/cards/${cardId}/apple`} className="flex h-14 items-center justify-center gap-2 rounded-xl bg-black text-base font-semibold text-white">
      Ajouter à Apple Wallet
    </a>
  );
  const google = (
    <a
      key="google"
      href={`/api/v1/public/cards/${cardId}/google`}
      className="flex h-14 items-center justify-center gap-2 rounded-xl border border-line bg-surface text-base font-semibold text-ink"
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
      <button type="button" onClick={() => setConfirming(true)} className="text-center text-sm text-muted underline">
        Supprimer mes données
      </button>
    );
  }
  return (
    <Card className="flex flex-col gap-3">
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
