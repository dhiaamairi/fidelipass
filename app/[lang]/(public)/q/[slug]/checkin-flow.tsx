"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { CheckCircleIcon, ExclamationTriangleIcon, GiftIcon, TicketIcon } from "@/components/icons";
import { Alert, buttonClass, EmptyState, Spinner } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import type { PublicMerchant } from "@/lib/client/card";
import { useT } from "@/lib/i18n/client";
import { EnrollFlow } from "../../[slug]/enroll-flow";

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

export type CheckinSource = { method: "counter_qr" | "nfc"; token: string };

// Après le scan du QR du comptoir ou le contact avec le présentoir NFC : la demande part, puis la
// page attend la réponse de l'employé.
export function CheckinFlow({ slug, source }: { slug: string; source: CheckinSource }) {
  const { token } = source;
  const nfc = source.method === "nfc";
  const t = useT("public");
  const common = useT("common");
  const [merchant, setMerchant] = useState<PublicMerchant | null>(null);
  const [phase, setPhase] = useState<Phase>(token ? { name: "sending" } : { name: "error", message: t("checkin.incomplete") });
  // Envoi de la demande : 0 au contact, puis 1 une fois la carte créée ou retrouvée sur cette page.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    api<PublicMerchant>(`/api/v1/public/merchants/${encodeURIComponent(slug)}`)
      .then(setMerchant)
      .catch(() => {}); // nom du commerce facultatif : la demande fonctionne sans
  }, [slug]);

  const onSendError = useEffectEvent((error: unknown) => {
    // Pas de carte chez ce commerce sur ce téléphone (pas de cookie, ou cookie d'un autre commerce).
    // Encore aucune carte juste après l'inscription (cookie refusé par le navigateur) : on s'arrête.
    const noCard = error instanceof ApiClientError && (error.code === "UNAUTHENTICATED" || error.code === "CARD_NOT_FOUND");
    if (noCard && attempt === 0) setPhase({ name: "no-card" });
    else setPhase({ name: "error", message: errorText(error) });
  });

  useEffect(() => {
    if (!token) return;
    api<{ requestId: string }>("/api/v1/public/checkin", { method: "POST", body: nfc ? { nfc: token } : { token } }).then(
      (created) => setPhase({ name: "waiting", requestId: created.requestId }),
      onSendError,
    );
  }, [token, nfc, attempt]);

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

  const name = merchant?.name ?? t("checkin.thisMerchant");
  if (phase.name === "sending" || phase.name === "waiting") {
    return (
      <div className="flex flex-1 animate-fade-up flex-col items-center justify-center gap-5 py-12 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Spinner className="size-7" />
        </span>
        <div className="flex max-w-sm flex-col gap-2">
          <h1 className="text-2xl font-bold">{phase.name === "sending" ? t("checkin.sending") : t("checkin.sent")}</h1>
          <p className="text-muted">{phase.name === "sending" ? t("checkin.sendingText", { name }) : t("checkin.sentText")}</p>
        </div>
      </div>
    );
  }
  // Présentoir NFC sans carte : l'inscription (ou la carte retrouvée par SMS) se fait ici, puis la
  // demande part toute seule (jeton fixe, toujours valable). Le QR du comptoir, lui, a expiré entre-
  // temps (30 s) : inscription sur sa page, puis nouveau scan.
  if (phase.name === "no-card" && nfc) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="info">{t("checkin.enrollNfc")}</Alert>
        <EnrollFlow
          slug={slug}
          onCard={() => {
            setPhase({ name: "sending" });
            setAttempt(1);
          }}
        />
      </div>
    );
  }
  if (phase.name === "no-card") {
    return (
      <EmptyState
        icon={<TicketIcon />}
        title={t("checkin.noCardTitle", { name })}
        action={
          <Link href={`/${encodeURIComponent(slug)}`} className={`${buttonClass("primary", "lg")} rounded-full px-7`}>
            {t("checkin.noCardAction")}
          </Link>
        }
      >
        {t("checkin.noCardText")}
      </EmptyState>
    );
  }
  if (phase.name === "error") {
    return (
      <EmptyState icon={<ExclamationTriangleIcon />} tone="danger" title={t("checkin.impossible")}>
        {phase.message}
      </EmptyState>
    );
  }

  const { result } = phase;
  const unit = (count: number) => common(result.card.type === "stamps" ? "card.units.stamps" : "card.units.points", { count });
  const cardLink = (
    <Link href={`/c/${result.cardId}`} className={`${buttonClass("primary", "lg")} rounded-full px-7`}>
      {t("checkin.seeCard")}
    </Link>
  );
  if (result.status === "confirmed") {
    return (
      <EmptyState icon={result.card.rewardAvailable ? <GiftIcon /> : <CheckCircleIcon />} tone="success" title={result.card.rewardAvailable ? t("checkin.unlocked") : t("checkin.added")} action={cardLink}>
        <span className="tabular-nums">
          {result.delta && result.delta > 1 ? `+${result.delta} ${unit(result.delta)} · ` : ""}
          {t("checkin.cardBalance", { merchant: result.merchantName, balance: result.card.balance, goal: result.card.goal, unit: unit(result.card.goal) })}
        </span>
        {result.card.rewardAvailable && ` ${t("checkin.rewardShow", { reward: result.card.rewardLabel })}`}
      </EmptyState>
    );
  }
  return (
    <EmptyState icon={<ExclamationTriangleIcon />} tone="danger" title={result.status === "rejected" ? t("checkin.rejected") : t("checkin.expired")} action={cardLink}>
      {result.status === "rejected" ? t("checkin.rejectedText") : t(nfc ? "checkin.expiredTextNfc" : "checkin.expiredText")}
    </EmptyState>
  );
}
