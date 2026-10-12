"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { Alert, Button, Card, Field, Input, PageSpinner } from "@/components/ui";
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
} from "@/lib/client/counter";
import { useIdempotencyKey } from "./use-idempotency-key";
import type { ScreenProps } from "./counter-app";

type Flash = { tone: "success" | "danger" | "warning" | "info"; text: string; voidId?: string };

// Fiche de la carte scannée : ajouter un tampon, remettre la récompense, annuler une erreur.
export function CardScreen({
  session,
  onAuthError,
  navigate,
  cardToken,
  method,
  notice,
}: ScreenProps & { cardToken: string; method: CounterMethod; notice?: string }) {
  const [sheet, setSheet] = useState<CounterCardSheet | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [flash, setFlash] = useState<Flash | null>(notice ? { tone: "info", text: notice } : null);
  const [busy, setBusy] = useState<"earn" | "redeem" | "void" | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "redeem" } | { kind: "void"; transactionId: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const earnKey = useIdempotencyKey();
  const redeemKey = useIdempotencyKey();
  const voidKey = useIdempotencyKey();

  const fetchSheet = useCallback(() => counterApi<CounterCardSheet>(`/api/v1/counter/cards/${encodeURIComponent(cardToken)}`), [cardToken]);
  const onLoadError = useEffectEvent((error: unknown) => {
    if (onAuthError(error)) return;
    setLoadError(error instanceof ApiClientError && error.code === "CARD_NOT_FOUND" ? "Carte inconnue ou désactivée." : errorText(error));
  });

  useEffect(() => {
    let active = true;
    fetchSheet()
      .then((next) => active && setSheet(next))
      .catch((error: unknown) => active && onLoadError(error));
    // Les boutons « Annuler » disparaissent d'eux-mêmes après 5 minutes.
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [fetchSheet]);

  async function reload() {
    try {
      setSheet(await fetchSheet());
      setNow(Date.now());
    } catch {
      // la fiche affichée reste valable ; elle sera rafraîchie à la prochaine opération
    }
  }

  function applyCard(card: CardView) {
    setSheet((prev) => prev && { ...prev, ...card, remaining: Math.max(0, card.goal - card.balance) });
  }

  function fail(error: unknown) {
    if (onAuthError(error)) return;
    const tone = error instanceof ApiClientError && (error.status === 409 || error.status === 429) ? "warning" : "danger";
    setFlash({ tone, text: errorText(error) });
  }

  async function earn() {
    if (!sheet) return;
    setBusy("earn");
    setFlash(null);
    setConfirm(null);
    try {
      const value = Number(amount.replace(",", "."));
      const body = { cardToken, method, ...(sheet.programType === "points" ? { amount: value } : {}) };
      const result = await earnKey.run((idempotencyKey) =>
        counterApi<OperationResult>("/api/v1/counter/transactions", { method: "POST", body, idempotencyKey }),
      );
      const delta = result.card.balance - sheet.balance;
      const added = sheet.programType === "stamps" ? "Tampon ajouté" : `+${delta} point${delta > 1 ? "s" : ""}`;
      const unlocked = result.card.rewardAvailable && !sheet.rewardAvailable ? " · Récompense débloquée !" : "";
      applyCard(result.card);
      setFlash({ tone: "success", text: `${added} · ${result.card.balance} / ${result.card.goal}${unlocked}`, voidId: result.transactionId });
      setAmount("");
      navigator.vibrate?.(60);
      void reload();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  async function redeem() {
    if (!sheet) return;
    setBusy("redeem");
    setFlash(null);
    setConfirm(null);
    try {
      const result = await redeemKey.run((idempotencyKey) =>
        counterApi<OperationResult>("/api/v1/counter/redemptions", { method: "POST", body: { cardToken, method }, idempotencyKey }),
      );
      applyCard(result.card);
      setFlash({ tone: "success", text: `Récompense remise : ${sheet.rewardLabel}`, voidId: result.transactionId });
      navigator.vibrate?.(60);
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
      setFlash({ tone: "info", text: `Opération annulée · ${result.card.balance} / ${result.card.goal}` });
      void reload();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  }

  if (loadError) {
    return (
      <>
        <Alert>{loadError}</Alert>
        <Button size="lg" onClick={() => navigate({ name: "scan" })}>
          Retour au scan
        </Button>
      </>
    );
  }
  if (!sheet) return <PageSpinner />;

  const slots = stampSlots(sheet.balance, sheet.goal);
  const unit = sheet.programType === "stamps" ? "tampons" : "points";
  const amountValue = Number(amount.replace(",", "."));
  return (
    <>
      <Card className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-2xl font-bold">{sheet.firstName}</h1>
          <p className="text-lg">
            <span className="text-3xl font-bold">{sheet.balance}</span> / {sheet.goal} {unit}
          </p>
        </div>
        {slots ? (
          <div className="flex flex-wrap gap-2" aria-hidden>
            {slots.map((slot, i) => (
              <span key={i} className={`size-8 rounded-full border-2 border-brand ${slot.filled ? "bg-brand" : ""}`} />
            ))}
          </div>
        ) : (
          <div className="h-3 overflow-hidden rounded-full bg-brand-soft" aria-hidden>
            <div className="h-full bg-brand" style={{ width: `${progressPercent(sheet.balance, sheet.goal)}%` }} />
          </div>
        )}
        {sheet.rewardAvailable && (
          <div className="flex flex-col gap-3 rounded-xl bg-success-soft p-4">
            <p className="font-semibold text-success">Récompense disponible : {sheet.rewardLabel}</p>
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
      </Card>

      {flash && (
        <div className="flex flex-col gap-2">
          <Alert tone={flash.tone}>{flash.text}</Alert>
          {flash.voidId &&
            (confirm?.kind === "void" && confirm.transactionId === flash.voidId ? (
              <VoidConfirm loading={busy === "void"} onCancel={() => setConfirm(null)} onConfirm={() => voidOperation(confirm.transactionId)} />
            ) : (
              <Button variant="ghost" onClick={() => setConfirm({ kind: "void", transactionId: flash.voidId! })} disabled={busy !== null}>
                Annuler cette opération
              </Button>
            ))}
        </div>
      )}

      {sheet.programType === "points" ? (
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
              className="text-xl"
            />
          </Field>
          <Button size="lg" onClick={earn} loading={busy === "earn"} disabled={busy !== null || !(amountValue > 0)}>
            Ajouter les points
          </Button>
        </div>
      ) : (
        <Button size="lg" className="h-20 text-2xl" onClick={earn} loading={busy === "earn"} disabled={busy !== null}>
          + 1 tampon
        </Button>
      )}

      {sheet.recent.length > 0 && (
        <Card>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Dernières opérations</h2>
          <ul className="divide-y divide-line">
            {sheet.recent.map((op) => (
              <li key={op.transactionId} className="flex flex-col gap-2 py-2">
                <div className="flex items-center justify-between gap-3">
                  <div className={op.voided ? "text-muted line-through" : ""}>
                    <p className="font-medium">{operationLabel(op, sheet.programType)}</p>
                    <p className="text-xs text-muted">
                      {timeLabel(op.createdAt, now)}
                      {op.staffName ? ` · ${op.staffName}` : ""}
                      {op.voided ? " · annulée" : ""}
                    </p>
                  </div>
                  {canVoid(op, session.staff.role, now) && !(confirm?.kind === "void" && confirm.transactionId === op.transactionId) && (
                    <Button variant="ghost" onClick={() => setConfirm({ kind: "void", transactionId: op.transactionId })} disabled={busy !== null}>
                      Annuler
                    </Button>
                  )}
                </div>
                {confirm?.kind === "void" && confirm.transactionId === op.transactionId && flash?.voidId !== op.transactionId && (
                  <VoidConfirm loading={busy === "void"} onCancel={() => setConfirm(null)} onConfirm={() => voidOperation(op.transactionId)} />
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Button variant="secondary" size="lg" onClick={() => navigate({ name: "scan" })}>
        Client suivant
      </Button>
    </>
  );
}

function VoidConfirm({ loading, onCancel, onConfirm }: { loading: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-danger-soft p-3">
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
