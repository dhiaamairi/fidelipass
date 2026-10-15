"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { CheckCircleIcon, ExclamationTriangleIcon, GiftIcon, TicketIcon } from "@/components/icons";
import { buttonClass, EmptyState, Spinner } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import type { PublicMerchant } from "@/lib/client/card";

type Status = {
  status: "pending" | "confirmed" | "rejected" | "expired";
  cardId: string;
  merchantName: string;
  card: { balance: number; goal: number; type: "stamps" | "points"; rewardLabel: string; rewardAvailable: boolean };
  delta: number | null;
};

type Phase =
  | { name: "sending" }
  | { name: "waiting"; requestId: string }
  | { name: "done"; result: Status }
  | { name: "no-card" }
  | { name: "error"; message: string };

const POLL_MS = 2000;

// Après le scan du QR du comptoir : la demande part, puis la page attend la réponse de l'employé.
export function CheckinFlow({ slug, token }: { slug: string; token: string }) {
  const [merchant, setMerchant] = useState<PublicMerchant | null>(null);
  const [phase, setPhase] = useState<Phase>(token ? { name: "sending" } : { name: "error", message: "Ce lien est incomplet : scannez à nouveau le QR code du comptoir." });

  useEffect(() => {
    api<PublicMerchant>(`/api/v1/public/merchants/${encodeURIComponent(slug)}`)
      .then(setMerchant)
      .catch(() => {}); // nom du commerce facultatif : la demande fonctionne sans
  }, [slug]);

  const onSendError = useEffectEvent((error: unknown) => {
    // Pas de carte chez ce commerce sur ce téléphone (pas de cookie, ou cookie d'un autre commerce).
    if (error instanceof ApiClientError && (error.code === "UNAUTHENTICATED" || error.code === "CARD_NOT_FOUND")) setPhase({ name: "no-card" });
    else setPhase({ name: "error", message: errorText(error) });
  });

  useEffect(() => {
    if (!token) return;
    api<{ requestId: string }>("/api/v1/public/checkin", { method: "POST", body: { token } }).then(
      (created) => setPhase({ name: "waiting", requestId: created.requestId }),
      onSendError,
    );
  }, [token]);

  const requestId = phase.name === "waiting" ? phase.requestId : null;
  useEffect(() => {
    if (!requestId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const status = await api<Status>(`/api/v1/public/checkin/${requestId}`);
        if (!active) return;
        if (status.status !== "pending") return setPhase({ name: "done", result: status });
      } catch {
        // réseau du téléphone instable : on réessaie
      }
      if (active) timer = setTimeout(poll, POLL_MS);
    }
    timer = setTimeout(poll, POLL_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [requestId]);

  const name = merchant?.name ?? "ce commerce";
  if (phase.name === "sending" || phase.name === "waiting") {
    return (
      <div className="flex flex-1 animate-fade-up flex-col items-center justify-center gap-5 py-12 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Spinner className="size-7" />
        </span>
        <div className="flex max-w-sm flex-col gap-2">
          <h1 className="text-2xl font-bold">{phase.name === "sending" ? "Envoi de votre demande…" : "Demande envoyée"}</h1>
          <p className="text-muted">
            {phase.name === "sending" ? `Un instant, ${name} reçoit votre demande de tampon.` : "Restez sur cette page : l'employé valide votre tampon au comptoir."}
          </p>
        </div>
      </div>
    );
  }
  if (phase.name === "no-card") {
    return (
      <EmptyState
        icon={<TicketIcon />}
        title={`Pas encore de carte chez ${name}`}
        action={
          <Link href={`/${encodeURIComponent(slug)}`} className={`${buttonClass("primary", "lg")} rounded-full px-7`}>
            Créer ma carte ou la retrouver
          </Link>
        }
      >
        Créez votre carte en 30 secondes (ou retrouvez-la si vous en avez déjà une), puis scannez à nouveau le QR code du comptoir.
      </EmptyState>
    );
  }
  if (phase.name === "error") {
    return (
      <EmptyState icon={<ExclamationTriangleIcon />} tone="danger" title="Demande impossible">
        {phase.message}
      </EmptyState>
    );
  }

  const { result } = phase;
  const unit = result.card.type === "stamps" ? "tampons" : "points";
  const cardLink = (
    <Link href={`/c/${result.cardId}`} className={`${buttonClass("primary", "lg")} rounded-full px-7`}>
      Voir ma carte
    </Link>
  );
  if (result.status === "confirmed") {
    return (
      <EmptyState icon={result.card.rewardAvailable ? <GiftIcon /> : <CheckCircleIcon />} tone="success" title={result.card.rewardAvailable ? "Récompense débloquée !" : "Tampon ajouté !"} action={cardLink}>
        <span className="tabular-nums">
          {result.delta && result.delta > 1 ? `+${result.delta} ${unit} · ` : ""}Votre carte {result.merchantName} : {result.card.balance} / {result.card.goal} {unit}.
        </span>
        {result.card.rewardAvailable && ` ${result.card.rewardLabel} : montrez votre carte au comptoir.`}
      </EmptyState>
    );
  }
  return (
    <EmptyState icon={<ExclamationTriangleIcon />} tone="danger" title={result.status === "rejected" ? "Demande refusée" : "Demande expirée"} action={cardLink}>
      {result.status === "rejected"
        ? "Le commerce n'a pas validé cette demande. Adressez-vous au comptoir."
        : "Personne ne l'a validée dans les 5 minutes. Scannez à nouveau le QR code du comptoir."}
    </EmptyState>
  );
}
