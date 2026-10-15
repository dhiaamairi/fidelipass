"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircleIcon, ExclamationTriangleIcon, GiftIcon, PhoneIcon, SparklesIcon, TicketIcon } from "@/components/icons";
import { LoyaltyCard } from "@/components/loyalty-card";
import { Alert, Button, buttonClass, Card, EmptyState, PRESSABLE, Skeleton } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { detectPlatform, remainingLabel, walletOrder, type CustomerCard, type Platform, type WalletKind } from "@/lib/client/card";

type State =
  | { name: "loading" }
  | { name: "ready"; card: CustomerCard }
  | { name: "error"; reason: "signed-out" | "unknown" | "other"; message: string }
  | { name: "erased" };

export function CardView({ cardId }: { cardId: string }) {
  const [state, setState] = useState<State>({ name: "loading" });
  const platform = useSyncExternalStore(noSubscribe, () => detectPlatform(navigator.userAgent), () => "other" as Platform);
  // Données supprimées depuis ce navigateur : le cookie n'existe plus, on le redit après un rechargement.
  const erasedHere = useSyncExternalStore(noSubscribe, () => wasErased(cardId), () => false);

  useEffect(() => {
    if (erasedHere) return;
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
  }, [cardId, erasedHere]);

  if (state.name === "erased" || erasedHere) {
    return (
      <EmptyState icon={<CheckCircleIcon />} tone="success" title="Données supprimées">
        Votre carte n&apos;est plus active : vous pouvez la retirer de votre Wallet.
      </EmptyState>
    );
  }
  if (state.name === "loading") {
    return (
      <div className="flex flex-col gap-5" role="status" aria-label="Chargement de la carte">
        <Skeleton className="h-[30rem] w-full rounded-[28px]" />
        <Skeleton className="h-14 w-full rounded-full" />
      </div>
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
        <EmptyState icon={<PhoneIcon />} title="Carte non disponible ici" action={home}>
          Votre carte s&apos;ouvre dans le navigateur où vous l&apos;avez créée. Sur un autre téléphone, ou si l&apos;historique du navigateur a
          été effacé, retrouvez-la sur la page du commerce avec « J&apos;ai déjà une carte ».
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
            Votre récompense vous attend : présentez votre carte au comptoir.
          </p>
        </div>
      ) : (
        <p className="text-center text-lg font-medium">
          {remainingLabel({ balance: card.balance, goal: card.goal, type: card.program.type, rewardLabel: card.program.rewardLabel })}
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

      <WalletButtons cardId={card.cardId} kinds={walletOrder(platform, card.wallets)} />

      {card.lastMessage && (
        <Card>
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Message de {card.merchant.name}</p>
          <p className="mt-1.5">{card.lastMessage}</p>
        </Card>
      )}

      <EraseMyData
        onErased={() => {
          rememberErased(card.cardId);
          setState({ name: "erased" });
        }}
      />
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

// Le bouton du Wallet du téléphone passe en premier ; un Wallet non configuré n'est pas proposé.
// (Avant la mise en ligne : remplacer par les badges officiels « Ajouter à Apple Wallet » /
// « Ajouter à Google Wallet », obligatoires.)
function WalletButtons({ cardId, kinds }: { cardId: string; kinds: WalletKind[] }) {
  if (kinds.length === 0) {
    return <p className="text-center text-sm text-muted">L&apos;ajout au Wallet arrive bientôt. En attendant, gardez cette page : c&apos;est votre carte.</p>;
  }
  const styles: Record<WalletKind, string> = {
    apple: "bg-black text-white dark:ring-1 dark:ring-white/25",
    google: "bg-surface text-ink ring-1 ring-line",
  };
  return (
    <div className="flex flex-col gap-3">
      {kinds.map((kind) => (
        <a
          key={kind}
          href={`/api/v1/public/cards/${cardId}/${kind}`}
          className={`flex h-14 items-center justify-center rounded-full text-base font-semibold ${styles[kind]} ${PRESSABLE}`}
        >
          {kind === "apple" ? "Ajouter à Apple Wallet" : "Ajouter à Google Wallet"}
        </a>
      ))}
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
