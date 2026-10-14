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
import { isNetworkError } from "@/lib/client/offline";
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
      setLoadError("Hors ligne, et cette carte n'a jamais été ouverte sur cette tablette : réessayez au retour du réseau.");
      return;
    }
    if (onAuthError(error)) return;
    haptic("error");
    setLoadError(error instanceof ApiClientError && error.code === "CARD_NOT_FOUND" ? "Carte inconnue ou désactivée." : errorText(error));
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
      setFlash({ tone: "danger", text: error instanceof Error ? error.message : "Opération non gardée." });
      return;
    }
    haptic("success");
    setStale(true);
    setQueued(offline.pendingFor(cardToken).length);
    if (card.programType === "stamps") setCard((prev) => prev && { ...prev, balance: prev.balance + 1, rewardAvailable: prev.balance + 1 >= prev.goal });
    setAmount("");
    setFlash({
      tone: "warning",
      text: card.programType === "stamps" ? "Hors ligne : tampon gardé sur la tablette, envoyé dès le retour du réseau." : "Hors ligne : points gardés sur la tablette, envoyés dès le retour du réseau.",
      undoQueued: idempotencyKey,
    });
  }

  function cancelQueued(idempotencyKey: string) {
    offline.cancel(idempotencyKey);
    setQueued(offline.pendingFor(cardToken).length);
    if (card?.programType === "stamps") setCard((prev) => prev && { ...prev, balance: prev.balance - 1, rewardAvailable: prev.balance - 1 >= prev.goal });
    setFlash({ tone: "info", text: "Opération en attente retirée." });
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
      const body = { cardToken, method, ...(card.programType === "points" ? { amount: value } : {}) };
      const result = await earnKey.run((idempotencyKey) => {
        usedKey = idempotencyKey;
        return counterApi<OperationResult>("/api/v1/counter/transactions", { method: "POST", body, idempotencyKey });
      });
      offline.markOnline();
      const delta = result.card.balance - card.balance;
      const added =
        card.programType === "stamps" ? (delta > 1 ? `${delta} tampons ajoutés` : "Tampon ajouté") : `+${delta} point${delta > 1 ? "s" : ""}`;
      const unlocked = result.card.rewardAvailable && !card.rewardAvailable ? " · Récompense débloquée !" : "";
      // Vibration et tampon qui s'imprime au même instant (même cause, même moment).
      haptic("success");
      applyCard(result.card);
      setFlash({ tone: "success", text: `${added} · ${result.card.balance} / ${result.card.goal}${unlocked}`, undoId: result.transactionId });
      setAmount("");
      void reload();
    } catch (error) {
      if (isNetworkError(error) && usedKey) {
        earnKey.reset();
        queueOffline(usedKey, card.programType === "points" ? value : undefined);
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
      setFlash({ tone: "success", text: `Récompense remise : ${card.rewardLabel}`, undoId: result.transactionId });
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
      setFlash({ tone: "info", text: `Opération annulée · ${result.card.balance} / ${result.card.goal}` });
      void reload();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  const unit = card?.programType === "points" ? "points" : "tampons";
  const amountValue = Number(amount.replace(",", "."));

  return (
    <>
      <SheetHeader
        title={card ? card.firstName : loadError ? "Carte" : <Skeleton className="h-8 w-40" />}
        subtitle={
          card && (
            <span className="tabular-nums">
              {card.balance} / {card.goal} {unit}
              {stale && <span className="font-semibold text-warning"> · non à jour (hors ligne)</span>}
            </span>
          )
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
        {loadError ? (
          <div className="flex flex-col gap-4">
            <Alert>{loadError}</Alert>
            <Button size="lg" onClick={close}>
              Retour au scan
            </Button>
          </div>
        ) : !card ? (
          <div className="flex flex-col gap-4" role="status" aria-label="Chargement de la carte">
            <Skeleton className="mx-auto h-36 w-full max-w-sm rounded-2xl" />
            <Skeleton className="h-20 w-full rounded-2xl" />
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {notice && <Alert tone="info">{notice}</Alert>}

            <StampProgress balance={card.balance} goal={card.goal} programType={card.programType} />

            {stale && (
              <Alert tone="warning">
                Hors ligne : solde de la dernière visite{queued > 0 ? `, plus ${queued} opération${queued > 1 ? "s" : ""} en attente d'envoi` : ""}. La
                récompense ne peut pas être remise sans réseau.
              </Alert>
            )}

            {card.rewardAvailable && !stale && (
              <div className="flex animate-fade-up flex-col gap-3 rounded-2xl bg-success-soft p-4">
                <p className="flex items-center gap-2 font-semibold text-success">
                  <GiftIcon className="size-5 shrink-0" />
                  Récompense disponible : {card.rewardLabel}
                </p>
                {confirm?.kind === "redeem" ? (
                  <div className="flex gap-3">
                    <Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>
                      Pas maintenant
                    </Button>
                    <Button className="flex-1" onClick={redeem} loading={busy === "redeem"}>
                      Confirmer la remise
                    </Button>
                  </div>
                ) : (
                  <Button onClick={() => setConfirm({ kind: "redeem" })} disabled={busy !== null}>
                    Utiliser la récompense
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
                      Annuler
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
                <Field label="Montant du passage (€)">
                  <Input
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      earnKey.reset();
                    }}
                    inputMode="decimal"
                    placeholder="12,50"
                    className="text-xl tabular-nums"
                  />
                </Field>
                <Button size="lg" onClick={earn} loading={busy === "earn"} disabled={busy !== null || !(amountValue > 0)}>
                  Ajouter les points
                </Button>
              </div>
            ) : (
              <Button size="lg" className="h-20 text-2xl" onClick={earn} loading={busy === "earn"} disabled={busy !== null}>
                + {card.bonus?.multiplier ?? 1} tampon{(card.bonus?.multiplier ?? 1) > 1 ? "s" : ""}
              </Button>
            )}

            {card.recent.length > 0 && (
              <section className="mt-2">
                <h3 className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-muted uppercase">Dernières opérations</h3>
                <ul className="divide-y divide-line rounded-2xl bg-fill px-4">
                  {card.recent.map((op) => {
                    const confirming = confirm?.kind === "void" && confirm.transactionId === op.transactionId;
                    return (
                      <li key={op.transactionId} className="flex flex-col gap-2 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className={op.voided ? "text-muted line-through" : ""}>
                            <p className="font-medium">{operationLabel(op, card.programType)}</p>
                            <p className="text-xs text-muted">
                              {timeLabel(op.createdAt, now)}
                              {op.staffName ? ` · ${op.staffName}` : ""}
                              {op.voided ? " · annulée" : ""}
                            </p>
                          </div>
                          {canVoid(op, session.staff, now) && !confirming && op.transactionId !== flash?.undoId && (
                            <Button variant="ghost" onClick={() => setConfirm({ kind: "void", transactionId: op.transactionId })} disabled={busy !== null}>
                              Annuler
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
          </div>
        )}
      </div>
    </>
  );
}

// Tampons du client : ceux gagnés depuis l'affichage précédent « s'impriment » un à un.
function StampProgress({ balance, goal, programType }: { balance: number; goal: number; programType: "stamps" | "points" }) {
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
    <ol className="mx-auto grid w-full max-w-sm grid-cols-5 gap-3" aria-label={`${balance} tampons sur ${goal}`}>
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
  return (
    <div className="flex animate-fade-up items-center gap-3 rounded-xl bg-danger-soft p-3">
      <p className="flex-1 text-sm font-semibold text-danger">Annuler cette opération ?</p>
      <Button variant="secondary" onClick={onCancel} disabled={loading}>
        Non
      </Button>
      <Button variant="danger" onClick={onConfirm} loading={loading}>
        Oui
      </Button>
    </div>
  );
}
