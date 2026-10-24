"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { GiftIcon, UndoIcon } from "@/components/icons";
import { SheetHeader, useSheet } from "@/components/sheet";
import { Alert, Button, Field, Input, PRESSABLE, Skeleton } from "@/components/ui";
import { ApiClientError, errorText } from "@/lib/client/api";
import { canVoid, counterApi, timeLabel, type StaffSession } from "@/lib/client/counter";
import { formatCents, parseEuros, type CounterGiftCard, type GiftOperationResult } from "@/lib/client/gift-cards";
import { haptic } from "@/lib/client/haptics";
import { isNetworkError } from "@/lib/client/offline";
import { useLocale, useT } from "@/lib/i18n/client";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { formatGiftCode, giftLastValidDay } from "@/lib/loyalty/gift-code";
import { useIdempotencyKey } from "./use-idempotency-key";

type Flash = { tone: "success" | "danger" | "warning" | "info"; text: string; undoId?: string };

// Feuille « carte cadeau » : solde, fin de validité, débit d'un montant, annulation d'une erreur.
// Jamais hors ligne : seul le serveur connaît le solde à jour.
export function GiftCardPanel({
  session,
  code,
  online,
  onAuthError,
}: {
  session: StaffSession;
  code: string;
  online: boolean;
  onAuthError: (error: unknown) => boolean;
}) {
  const t = useT("counter");
  const common = useT("common");
  const locale = useLocale();
  const { close } = useSheet();
  const [card, setCard] = useState<CounterGiftCard | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState<"redeem" | "void" | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const redeemKey = useIdempotencyKey();
  const voidKey = useIdempotencyKey();
  const path = `/api/v1/counter/gift-cards/${encodeURIComponent(code)}`;
  const money = (cents: number) => formatCents(locale, cents);

  const onLoadError = useEffectEvent((error: unknown) => {
    if (onAuthError(error)) return;
    haptic("error");
    if (isNetworkError(error)) setLoadError(t("gift.offline"));
    else setLoadError(error instanceof ApiClientError && error.code === "GIFT_CARD_NOT_FOUND" ? t("gift.unknown") : errorText(error));
  });

  useEffect(() => {
    let active = true;
    counterApi<CounterGiftCard>(path)
      .then((next) => active && setCard(next))
      .catch((error: unknown) => active && onLoadError(error));
    // Les boutons « Annuler » disparaissent d'eux-mêmes après 5 minutes.
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path]);

  function fail(error: unknown) {
    if (onAuthError(error)) return;
    haptic("error");
    const tone = error instanceof ApiClientError && (error.status === 409 || error.status === 429) ? "warning" : "danger";
    setFlash({ tone, text: isNetworkError(error) ? t("gift.offline") : errorText(error) });
  }

  const cents = parseEuros(amount);
  const tooMuch = card !== null && cents !== null && cents > card.balanceCents;

  async function redeem() {
    if (!card || cents === null || tooMuch) return;
    setBusy("redeem");
    setFlash(null);
    setConfirm(null);
    try {
      const result = await redeemKey.run((idempotencyKey) =>
        counterApi<GiftOperationResult>(`${path}/redeem`, { method: "POST", body: { amountCents: cents }, idempotencyKey }),
      );
      haptic("success");
      setCard(result.giftCard);
      setAmount("");
      setFlash({ tone: "success", text: t("gift.redeemed", { amount: money(cents), balance: money(result.giftCard.balanceCents) }), undoId: result.operationId });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function voidOperation(operationId: string) {
    setBusy("void");
    setConfirm(null);
    try {
      const result = await voidKey.run((idempotencyKey) =>
        counterApi<GiftOperationResult>(`${path}/void`, { method: "POST", body: { operationId }, idempotencyKey }),
      );
      setCard(result.giftCard);
      setFlash({ tone: "info", text: result.giftCard.state === "canceled" ? t("gift.saleVoided") : t("gift.voided", { balance: money(result.giftCard.balanceCents) }) });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  const lastDay = card ? formatDate(locale, giftLastValidDay(card.expiresAt), { dateStyle: "long" }) : "";
  return (
    <>
      <SheetHeader title={t("gift.title")} subtitle={<span className="font-mono tracking-wider">{formatGiftCode(code)}</span>} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
        {loadError ? (
          <div className="flex flex-col gap-4">
            <Alert>{loadError}</Alert>
            <Button size="lg" onClick={close}>
              {t("card.backToScan")}
            </Button>
          </div>
        ) : !card ? (
          <div className="flex flex-col gap-4" role="status" aria-label={t("gift.loading")}>
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-20 w-full rounded-2xl" />
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4 rounded-2xl bg-brand-soft p-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand">
                <GiftIcon className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-muted">{t("gift.balance")}</p>
                <p className="text-3xl font-bold tabular-nums">{money(card.balanceCents)}</p>
                <p className="text-sm text-muted">
                  {t("gift.of", { amount: money(card.initialCents) })} · {t("gift.validUntil", { date: lastDay })}
                </p>
              </div>
            </div>

            {card.state === "expired" && <Alert tone="warning">{t("gift.expired", { date: lastDay })}</Alert>}
            {card.state === "canceled" && <Alert>{t("gift.canceled")}</Alert>}
            {card.state === "empty" && <Alert tone="info">{t("gift.empty")}</Alert>}

            {flash && (
              <Alert
                key={`${flash.text}-${flash.undoId ?? ""}`}
                tone={flash.tone}
                action={
                  flash.undoId && (
                    <button
                      type="button"
                      onClick={() => flash.undoId && voidOperation(flash.undoId)}
                      disabled={busy !== null}
                      className={`-my-1.5 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 text-sm font-semibold text-ink disabled:opacity-40 ${PRESSABLE}`}
                    >
                      <UndoIcon className="size-4" />
                      {t("card.undo")}
                    </button>
                  )
                }
              >
                {flash.text}
              </Alert>
            )}

            {card.state === "active" && (
              <div className="flex flex-col gap-3">
                <Field label={t("gift.amount")} error={tooMuch ? t("gift.tooMuch", { amount: money(card.balanceCents) }) : null}>
                  <Input
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      redeemKey.reset();
                    }}
                    invalid={tooMuch}
                    inputMode="decimal"
                    placeholder={t("card.amountPlaceholder")}
                    className="text-xl tabular-nums"
                  />
                </Field>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setAmount(formatNumber(locale, card.balanceCents / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }));
                    redeemKey.reset();
                  }}
                >
                  {t("gift.all", { amount: money(card.balanceCents) })}
                </Button>
                <Button size="lg" onClick={redeem} loading={busy === "redeem"} disabled={busy !== null || !online || cents === null || cents <= 0 || tooMuch}>
                  {cents !== null && cents > 0 ? t("gift.redeem", { amount: money(cents) }) : t("gift.redeemDefault")}
                </Button>
                {!online && <p className="px-1 text-xs text-muted">{t("gift.offline")}</p>}
              </div>
            )}

            {card.recent.length > 0 && (
              <section className="mt-2">
                <h3 className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-muted uppercase">{t("card.recent")}</h3>
                <ul className="divide-y divide-line rounded-2xl bg-fill px-4">
                  {card.recent.map((op) => {
                    const confirming = confirm === op.operationId;
                    // Une vente ne s'annule que tant que rien n'a été dépensé (le serveur refuserait).
                    const voidable =
                      canVoid({ type: op.kind, voided: op.voided, createdAt: op.createdAt, staffId: op.staffId }, session.staff, now) &&
                      card.state !== "canceled" &&
                      (op.kind !== "sell" || card.balanceCents === card.initialCents);
                    return (
                      <li key={op.operationId} className="flex flex-col gap-2 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className={op.voided ? "text-muted line-through" : ""}>
                            <p className="font-medium tabular-nums">{t(op.kind === "sell" ? "gift.opSell" : "gift.opRedeem", { amount: money(op.amountCents) })}</p>
                            <p className="text-xs text-muted">
                              {timeLabel(op.createdAt, common, now)}
                              {op.staffName ? ` · ${op.staffName}` : ""}
                              {op.voided ? ` · ${t("card.voidedTag")}` : ""}
                            </p>
                          </div>
                          {voidable && !confirming && op.operationId !== flash?.undoId && (
                            <Button variant="ghost" onClick={() => setConfirm(op.operationId)} disabled={busy !== null || !online}>
                              {t("card.undo")}
                            </Button>
                          )}
                        </div>
                        {confirming && (
                          <div className="flex animate-fade-up items-center gap-3 rounded-xl bg-danger-soft p-3">
                            <p className="flex-1 text-sm font-semibold text-danger">{op.kind === "sell" ? t("gift.voidSaleConfirm") : t("card.voidConfirm")}</p>
                            <Button variant="secondary" onClick={() => setConfirm(null)} disabled={busy === "void"}>
                              {t("card.no")}
                            </Button>
                            <Button variant="danger" onClick={() => voidOperation(op.operationId)} loading={busy === "void"}>
                              {t("card.yes")}
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </>
  );
}
