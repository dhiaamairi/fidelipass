"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExclamationTriangleIcon, GiftIcon, TicketIcon } from "@/components/icons";
import { LanguageSwitcher } from "@/components/language-switcher";
import { QrCode } from "@/components/loyalty-card";
import { Alert, Button, buttonClass, Card, EmptyState, Skeleton } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { formatCents, type PublicGiftCard } from "@/lib/client/gift-cards";
import { useLocale, useT } from "@/lib/i18n/client";
import { formatDate } from "@/lib/i18n/format";
import { formatGiftCode, giftLastValidDay, giftScanValue, isGiftCode, normalizeGiftCode } from "@/lib/loyalty/gift-code";

type State = { name: "loading" } | { name: "ready"; card: PublicGiftCard } | { name: "unknown" } | { name: "error"; message: string };

// Carte cadeau du client : rien de personnel, seulement le commerce, le solde, la date de fin et
// le QR à présenter au comptoir. Le solde se relit quand le client revient sur la page.
export function GiftCardView({ slug, code: rawCode }: { slug: string; code: string }) {
  const t = useT("public");
  const common = useT("common");
  const locale = useLocale();
  const code = normalizeGiftCode(rawCode);
  const [state, setState] = useState<State>({ name: "loading" });

  useEffect(() => {
    let active = true;
    const refresh = () => void loadGiftCard(slug, code).then((next) => active && setState(next));
    refresh();
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [slug, code]);

  if (state.name === "loading") {
    return (
      <div className="flex flex-col gap-5" role="status" aria-label={t("giftCard.loading")}>
        <Skeleton className="h-56 w-full rounded-[28px]" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }
  if (state.name !== "ready") {
    const home = (
      <Link href="/" className={`${buttonClass("secondary", "lg")} rounded-full px-7`}>
        {common("notFound.home")}
      </Link>
    );
    if (state.name === "unknown") {
      return (
        <EmptyState icon={<TicketIcon />} title={t("giftCard.unknownTitle")} action={home}>
          {t("giftCard.unknownBody")}
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon={<ExclamationTriangleIcon />}
        tone="danger"
        title={t("giftCard.unavailableTitle")}
        action={
          <Button size="lg" className="rounded-full px-7" onClick={() => void loadGiftCard(slug, code).then(setState)}>
            {common("error.retry")}
          </Button>
        }
      >
        {state.message}
      </EmptyState>
    );
  }

  const { card } = state;
  const money = (cents: number) => formatCents(locale, cents);
  const lastDay = formatDate(locale, giftLastValidDay(card.expiresAt), { dateStyle: "long" });
  const usable = card.state === "active";
  const { colors } = card.merchant;
  return (
    <div className="flex flex-col gap-6">
      <section
        className="relative overflow-hidden rounded-[28px] p-6 shadow-[0_18px_40px_-18px_rgb(0_0_0/0.45)]"
        style={{ backgroundColor: colors.background, color: colors.text }}
        aria-label={t("giftCard.title")}
      >
        <div className="flex items-center gap-3">
          {card.merchant.logoUrl ? (
            // Logo du commerce (image envoyée ou adresse https) : simple <img>, sans optimisation Next.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.merchant.logoUrl} alt="" className="size-11 shrink-0 rounded-full bg-white/90 object-contain p-1" />
          ) : (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/20">
              <GiftIcon className="size-6" />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{card.merchant.name}</p>
            <p className="text-sm font-medium" style={{ color: colors.label }}>
              {t("giftCard.title")}
            </p>
          </div>
        </div>
        <p className="mt-8 text-sm font-medium" style={{ color: colors.label }}>
          {t("giftCard.balance")}
        </p>
        <p className="text-5xl font-bold tracking-tight tabular-nums">{money(card.balanceCents)}</p>
        <p className="mt-1 text-sm" style={{ color: colors.label }}>
          {t("giftCard.of", { amount: money(card.initialCents) })}
        </p>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-3 gap-y-1 text-sm">
          <span className="font-mono tracking-widest whitespace-nowrap">{formatGiftCode(card.code)}</span>
          <span className="text-right" style={{ color: colors.label }}>{t("giftCard.validUntil", { date: lastDay })}</span>
        </div>
      </section>

      {card.state === "expired" && <Alert tone="warning">{t("giftCard.expired", { date: lastDay })}</Alert>}
      {card.state === "canceled" && <Alert>{t("giftCard.canceled", { merchant: card.merchant.name })}</Alert>}
      {card.state === "empty" && <Alert tone="info">{t("giftCard.empty")}</Alert>}

      {usable && (
        <Card className="flex flex-col items-center gap-3 text-center">
          <div className="w-full max-w-60">
            <QrCode value={giftScanValue(card.code)} label={t("giftCard.qrLabel")} />
          </div>
          <p className="font-semibold">{t("giftCard.show")}</p>
          <p className="text-sm text-muted">{t("giftCard.keep")}</p>
        </Card>
      )}

      <p className="text-center text-sm text-muted">{t("giftCard.terms", { merchant: card.merchant.name, date: lastDay })}</p>

      <LanguageSwitcher className="self-center" />
    </div>
  );
}

async function loadGiftCard(slug: string, code: string): Promise<State> {
  if (!isGiftCode(code)) return { name: "unknown" };
  try {
    const card = await api<PublicGiftCard>(`/api/v1/public/gift-cards/${encodeURIComponent(slug)}/${encodeURIComponent(code)}`);
    return { name: "ready", card };
  } catch (error) {
    if (error instanceof ApiClientError && (error.code === "GIFT_CARD_NOT_FOUND" || error.code === "INVALID_INPUT")) return { name: "unknown" };
    return { name: "error", message: errorText(error) };
  }
}
