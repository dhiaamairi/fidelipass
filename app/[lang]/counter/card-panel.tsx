"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { CheckIcon, GiftIcon, SparklesIcon, UndoIcon } from "@/components/icons";
import { SheetHeader, useSheet } from "@/components/sheet";
import { Alert, Button, Field, Input, PRESSABLE, Skeleton } from "@/components/ui";
import { ApiClientError, errorText } from "@/lib/client/api";
import { progressPercent, stampSlots } from "@/lib/client/card";
import {
  canVoid,
  counterApi,
  operationLabel,
  timeLabel,
  type CardView,
  type CounterCardSheet,
  type CounterMethod,
  type OperationResult,
  type StaffSession,
} from "@/lib/client/counter";
import { haptic } from "@/lib/client/haptics";
import { isNetworkError, OFFLINE_LIMIT, OfflineQueueFullError } from "@/lib/client/offline";
import { useT } from "@/lib/i18n/client";
import { CounterOffers } from "./counter-offers";
import { NfcCardWriter } from "./nfc-card-writer";
import { useIdempotencyKey } from "./use-idempotency-key";
import { cardCache, type OfflineSync } from "./use-offline-sync";

type Flash = { tone: "success" | "danger" | "warning" | "info"; text: string; undoId?: string; undoQueued?: string };

// Hors ligne : la dernière fiche connue de cette carte (sans le bonus du moment, inconnu sans le
// serveur, ni les dernières opérations), ou rien si elle n'a jamais été ouverte sur la tablette.
function offlineSheet(cardToken: string): CounterCardSheet | null {
  const known = cardCache.get(cardToken);
  return known && { ...known, recent: [], bonus: null };
}

// Contenu de la feuille « carte du client » : ajouter un tampon, remettre la récompense, annuler
// une erreur. L'annulation immédiate se fait d'un geste (annuler un faux pas, pas de confirmation) ;
// la remise de la récompense et l'annulation d'une opération plus ancienne sont confirmées.
export function CardPanel({
  session,
  cardToken,
  method,
  notice,
  offline,
  onAuthError,
}: {
  session: StaffSession;
  cardToken: string;
  method: CounterMethod;
  notice?: string;
  offline: OfflineSync;
  onAuthError: (error: unknown) => boolean;
}) {
  const t = useT("counter");
  const common = useT("common");
  const { close } = useSheet();
  const [card, setCard] = useState<CounterCardSheet | null>(null);
  // Fiche affichée sans le serveur (hors ligne) : dernier solde connu, « non à jour ».
  const [stale, setStale] = useState(false);
  const [queued, setQueued] = useState(() => offline.pendingFor(cardToken).length);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [busy, setBusy] = useState<"earn" | "redeem" | "void" | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "redeem" } | { kind: "void"; transactionId: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const earnKey = useIdempotencyKey();
  const redeemKey = useIdempotencyKey();
  const voidKey = useIdempotencyKey();

  const fetchCard = useCallback(() => counterApi<CounterCardSheet>(`/api/v1/counter/cards/${encodeURIComponent(cardToken)}`), [cardToken]);
  const onLoaded = useEffectEvent((next: CounterCardSheet) => {
    cardCache.set(next);
    offline.markOnline();
    setStale(false);
    setCard(next);
  });
  const onLoadError = useEffectEvent((error: unknown) => {
    if (isNetworkError(error)) {
      offline.markOffline();
      const cached = offlineSheet(cardToken);
      if (cached) {
        setStale(true);
        setCard(cached);
        return;
      }
      setLoadError(t("card.offlineNeverOpened"));
      return;
    }
    if (onAuthError(error)) return;
    haptic("error");
    setLoadError(error instanceof ApiClientError && error.code === "CARD_NOT_FOUND" ? t("card.unknown") : errorText(error));
  });

  useEffect(() => {
    let active = true;
    fetchCard()
      .then((next) => active && onLoaded(next))
      .catch((error: unknown) => active && onLoadError(error));
    // Les boutons « Annuler » disparaissent d'eux-mêmes après 5 minutes.
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [fetchCard]);

  async function reload() {
    try {
      const next = await fetchCard();
      cardCache.set(next);
      setStale(false);
      setCard(next);
      setNow(Date.now());
    } catch {
      // la fiche affichée reste valable ; elle sera rafraîchie à la prochaine opération
    }
  }

  // Coupure réseau pendant l'ajout : l'opération est gardée avec la même clé d'idempotence et
  // partira au retour du réseau (le serveur dira si elle respecte les règles).
  function queueOffline(idempotencyKey: string, value: number | undefined) {
    if (!card) return;
    try {
      offline.enqueue({
        idempotencyKey,
        cardToken,
        amount: value,
        method,
        queuedAt: new Date().toISOString(),
        sessionToken: session.sessionToken,
        firstName: card.firstName,
      });
    } catch (error) {
      setFlash({ tone: "danger", text: error instanceof OfflineQueueFullError ? t("card.queueFull", { max: OFFLINE_LIMIT }) : t("card.storageUnavailable") });
      return;
    }
    haptic("success");
    setStale(true);
    setQueued(offline.pendingFor(cardToken).length);
    if (card.programType === "stamps") setCard((prev) => prev && { ...prev, balance: prev.balance + 1, rewardAvailable: prev.balance + 1 >= prev.goal });
    setAmount("");
    setFlash({
      tone: "warning",
      text: card.programType === "stamps" ? t("card.queuedStamp") : t("card.queuedPoints"),
      undoQueued: idempotencyKey,
    });
  }

  function cancelQueued(idempotencyKey: string) {
    offline.cancel(idempotencyKey);
    setQueued(offline.pendingFor(cardToken).length);
    if (card?.programType === "stamps") setCard((prev) => prev && { ...prev, balance: prev.balance - 1, rewardAvailable: prev.balance - 1 >= prev.goal });
    setFlash({ tone: "info", text: t("card.queuedRemoved") });
  }

  function applyCard(next: CardView) {
    setCard((prev) => prev && { ...prev, ...next, remaining: Math.max(0, next.goal - next.balance) });
  }

  function fail(error: unknown) {
    if (onAuthError(error)) return;
    haptic("error");
    const tone = error instanceof ApiClientError && (error.status === 409 || error.status === 429) ? "warning" : "danger";
    setFlash({ tone, text: errorText(error) });
  }

  async function earn() {
    if (!card) return;
    setBusy("earn");
    setFlash(null);
    setConfirm(null);
    let usedKey: string | null = null;
    const value = Number(amount.replace(",", "."));
    try {
      // Cartes à tampons : montant facultatif (chiffre d'affaires et panier moyen du tableau de bord).
      const sentAmount = card.programType === "points" || value > 0 ? value : undefined;
      const body = { cardToken, method, ...(sentAmount !== undefined ? { amount: sentAmount } : {}) };
      const result = await earnKey.run((idempotencyKey) => {
        usedKey = idempotencyKey;
        return counterApi<OperationResult>("/api/v1/counter/transactions", { method: "POST", body, idempotencyKey });
      });
      offline.markOnline();
      const delta = result.card.balance - card.balance;
      const added = card.programType === "stamps" ? t("card.stampAdded", { count: delta }) : t("card.pointsAdded", { count: delta, unit: common("card.units.points", { count: delta }) });
      const unlocked = result.card.rewardAvailable && !card.rewardAvailable ? ` · ${t("card.unlocked")}` : "";
      const referral = result.referralBonus ? ` · ${t("card.referral", { count: result.referralBonus })}` : "";
      // Vibration et tampon qui s'imprime au même instant (même cause, même moment).
      haptic("success");
      applyCard(result.card);
      setFlash({ tone: "success", text: t("card.flash", { added, balance: result.card.balance, goal: result.card.goal }) + unlocked + referral, undoId: result.transactionId });
      setAmount("");
      void reload();
    } catch (error) {
      if (isNetworkError(error) && usedKey) {
        earnKey.reset();
        queueOffline(usedKey, card.programType === "points" || value > 0 ? value : undefined);
      } else {
        fail(error);
      }
    } finally {
      setBusy(null);
    }
  }

  async function redeem() {
    if (!card) return;
    setBusy("redeem");
    setFlash(null);
    setConfirm(null);
    try {
      const result = await redeemKey.run((idempotencyKey) =>
        counterApi<OperationResult>("/api/v1/counter/redemptions", { method: "POST", body: { cardToken, method }, idempotencyKey }),
      );
      haptic("success");
      applyCard(result.card);
      setFlash({ tone: "success", text: t("card.rewardGiven", { reward: card.rewardLabel }), undoId: result.transactionId });
      void reload();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function voidOperation(transactionId: string) {
    setBusy("void");
    setConfirm(null);
    try {
      const result = await voidKey.run((idempotencyKey) =>
        counterApi<OperationResult>(`/api/v1/counter/transactions/${transactionId}/void`, { method: "POST", idempotencyKey }),
      );
      applyCard(result.card);
      // Barrée tout de suite : pas de second « Annuler » proposé le temps que la fiche se recharge.
      setCard((prev) => prev && { ...prev, recent: prev.recent.map((op) => (op.transactionId === transactionId ? { ...op, voided: true } : op)) });
      setFlash({ tone: "info", text: t("card.voided", { balance: result.card.balance, goal: result.card.goal }) });
      void reload();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  const unit = card ? common(card.programType === "points" ? "card.units.points" : "card.units.stamps", { count: card.goal }) : "";
  const amountValue = Number(amount.replace(",", "."));

  return (
    <>
      <SheetHeader
        title={card ? card.firstName : loadError ? t("card.fallbackTitle") : <Skeleton className="h-8 w-40" />}
        subtitle={
          card && (
            <span className="tabular-nums">
              {card.balance} / {card.goal} {unit}
              {stale && <span className="font-semibold text-warning"> · {t("card.staleTag")}</span>}
            </span>
          )
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
        {loadError ? (
          <div className="flex flex-col gap-4">
            <Alert>{loadError}</Alert>
            <Button size="lg" onClick={close}>
              {t("card.backToScan")}
            </Button>
          </div>
        ) : !card ? (
          <div className="flex flex-col gap-4" role="status" aria-label={t("card.loading")}>
            <Skeleton className="mx-auto h-36 w-full max-w-sm rounded-2xl" />
            <Skeleton className="h-20 w-full rounded-2xl" />
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {notice && <Alert tone="info">{notice}</Alert>}

            <StampProgress balance={card.balance} goal={card.goal} programType={card.programType} />

            {stale && (
              <Alert tone="warning">{queued > 0 ? t("card.staleNoticeQueued", { count: queued }) : t("card.staleNotice")}</Alert>
            )}

            {card.rewardAvailable && !stale && (
              <div className="flex animate-fade-up flex-col gap-3 rounded-2xl bg-success-soft p-4">
                <p className="flex items-center gap-2 font-semibold text-success">
                  <GiftIcon className="size-5 shrink-0" />
                  {t("card.rewardAvailable", { reward: card.rewardLabel })}
                </p>
                {confirm?.kind === "redeem" ? (
                  <div className="flex gap-3">
                    <Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>
                      {t("card.notNow")}
                    </Button>
                    <Button className="flex-1" onClick={redeem} loading={busy === "redeem"}>
                      {t("card.confirmRedeem")}
                    </Button>
                  </div>
                ) : (
                  <Button onClick={() => setConfirm({ kind: "redeem" })} disabled={busy !== null}>
                    {t("card.useReward")}
                  </Button>
                )}
              </div>
            )}

            {flash && (
              <Alert
                key={`${flash.text}-${flash.undoId ?? flash.undoQueued ?? ""}`}
                tone={flash.tone}
                action={
                  (flash.undoId || flash.undoQueued) && (
                    <button
                      type="button"
                      onClick={() => (flash.undoQueued ? cancelQueued(flash.undoQueued) : flash.undoId && voidOperation(flash.undoId))}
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

            {card.bonus && (
              <p className="flex items-center justify-center gap-2 rounded-2xl bg-brand-soft px-4 py-2.5 text-center font-semibold text-brand">
                <SparklesIcon className="size-5 shrink-0" />
                {card.bonus.label}
              </p>
            )}

            {card.programType === "points" ? (
              <div className="flex flex-col gap-3">
                <Field label={t("card.amount")}>
                  <Input
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      earnKey.reset();
                    }}
                    inputMode="decimal"
                    placeholder={t("card.amountPlaceholder")}
                    className="text-xl tabular-nums"
                  />
                </Field>
                <Button size="lg" onClick={earn} loading={busy === "earn"} disabled={busy !== null || !(amountValue > 0)}>
                  {t("card.addPoints")}
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <Button size="lg" className="h-20 text-2xl" onClick={earn} loading={busy === "earn"} disabled={busy !== null}>
                  {t("card.addStamp", { count: card.bonus?.multiplier ?? 1 })}
                </Button>
                {card.askAmount && (
                  <Field label={t("card.amountOptional")}>
                    <Input
                      value={amount}
                      onChange={(e) => {
                        setAmount(e.target.value);
                        earnKey.reset();
                      }}
                      inputMode="decimal"
                      placeholder={t("card.amountPlaceholder")}
                      className="tabular-nums"
                    />
                  </Field>
                )}
              </div>
            )}

            {!stale && (
              <CounterOffers cardToken={cardToken} offers={card.offers ?? []} online={offline.online} onUsed={() => void reload()} onAuthError={onAuthError} />
            )}

            {card.recent.length > 0 && (
              <section className="mt-2">
                <h3 className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-muted uppercase">{t("card.recent")}</h3>
                <ul className="divide-y divide-line rounded-2xl bg-fill px-4">
                  {card.recent.map((op) => {
                    const confirming = confirm?.kind === "void" && confirm.transactionId === op.transactionId;
                    return (
                      <li key={op.transactionId} className="flex flex-col gap-2 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className={op.voided ? "text-muted line-through" : ""}>
                            <p className="font-medium">{operationLabel(op, card.programType, common)}</p>
                            <p className="text-xs text-muted">
                              {timeLabel(op.createdAt, common, now)}
                              {op.staffName ? ` · ${op.staffName}` : ""}
                              {op.voided ? ` · ${t("card.voidedTag")}` : ""}
                            </p>
                          </div>
                          {canVoid(op, session.staff, now) && !confirming && op.transactionId !== flash?.undoId && (
                            <Button variant="ghost" onClick={() => setConfirm({ kind: "void", transactionId: op.transactionId })} disabled={busy !== null}>
                              {t("card.undo")}
                            </Button>
                          )}
                        </div>
                        {confirming && <VoidConfirm loading={busy === "void"} onCancel={() => setConfirm(null)} onConfirm={() => voidOperation(op.transactionId)} />}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <NfcCardWriter cardToken={cardToken} firstName={card.firstName} />
          </div>
        )}
      </div>
    </>
  );
}

// Tampons du client : ceux gagnés depuis l'affichage précédent « s'impriment » un à un.
function StampProgress({ balance, goal, programType }: { balance: number; goal: number; programType: "stamps" | "points" }) {
  const common = useT("common");
  const [shown, setShown] = useState({ balance, from: balance });
  if (shown.balance !== balance) setShown({ balance, from: shown.balance });
  const slots = programType === "stamps" ? stampSlots(balance, goal) : null;
  const isFresh = (i: number) => balance > shown.from && i >= shown.from && i < balance;

  if (!slots) {
    return (
      <div className="h-3 overflow-hidden rounded-full bg-fill" aria-hidden>
        <div className="h-full rounded-full bg-brand transition-[width] duration-[420ms] ease-spring" style={{ width: `${progressPercent(balance, goal)}%` }} />
      </div>
    );
  }
  return (
    <ol className="mx-auto grid w-full max-w-sm grid-cols-5 gap-3" aria-label={common("card.progress", { balance, unit: common("card.units.stamps", { count: balance }), goal })}>
      {slots.map((slot, i) => (
        <li
          key={i}
          className={`flex aspect-square items-center justify-center rounded-full ${slot.filled ? "bg-brand text-on-brand" : "ring-2 ring-line ring-inset"} ${isFresh(i) ? "animate-stamp-in" : ""}`}
          style={isFresh(i) ? { animationDelay: `${(i - shown.from) * 90}ms` } : undefined}
        >
          {slot.filled && <CheckIcon className="size-1/2" strokeWidth={3} />}
        </li>
      ))}
    </ol>
  );
}

function VoidConfirm({ loading, onCancel, onConfirm }: { loading: boolean; onCancel: () => void; onConfirm: () => void }) {
  const t = useT("counter");
  return (
    <div className="flex animate-fade-up items-center gap-3 rounded-xl bg-danger-soft p-3">
      <p className="flex-1 text-sm font-semibold text-danger">{t("card.voidConfirm")}</p>
      <Button variant="secondary" onClick={onCancel} disabled={loading}>
        {t("card.no")}
      </Button>
      <Button variant="danger" onClick={onConfirm} loading={loading}>
        {t("card.yes")}
      </Button>
    </div>
  );
}
