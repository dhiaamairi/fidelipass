"use client";

import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { ApiClientError, errorText } from "@/lib/client/api";
import { counterApi, timeLabel, type CheckinRequest, type OperationResult } from "@/lib/client/counter";
import { haptic } from "@/lib/client/haptics";
import { useT } from "@/lib/i18n/client";
import { useIdempotencyKey } from "./use-idempotency-key";

const GONE = new Set(["REQUEST_NOT_PENDING", "REQUEST_EXPIRED", "REQUEST_NOT_FOUND"]);

// Demandes de tampon envoyées par les clients qui ont scanné le QR du comptoir : l'employé valide
// (le tampon est ajouté comme un scan, mêmes règles) ou refuse.
export function RequestsTray({
  requests,
  onDone,
  onAuthError,
}: {
  requests: CheckinRequest[];
  onDone: (id: string, message: string | null) => void;
  onAuthError: (error: unknown) => boolean;
}) {
  const t = useT("counter");
  if (requests.length === 0) return null;
  return (
    <section aria-label={t("requests.label")} className="flex flex-col gap-2">
      <p className="px-1 text-xs font-semibold tracking-wide text-white/70 uppercase">{t("requests.count", { count: requests.length })}</p>
      <ul className="flex flex-col gap-2">
        {requests.map((request) => (
          <RequestRow key={request.id} request={request} onDone={onDone} onAuthError={onAuthError} />
        ))}
      </ul>
    </section>
  );
}

function RequestRow({
  request,
  onDone,
  onAuthError,
}: {
  request: CheckinRequest;
  onDone: (id: string, message: string | null) => void;
  onAuthError: (error: unknown) => boolean;
}) {
  const t = useT("counter");
  const common = useT("common");
  const confirmKey = useIdempotencyKey();
  const rejectKey = useIdempotencyKey();
  const [busy, setBusy] = useState<"confirm" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const points = request.programType === "points";
  const value = Number(amount.replace(",", "."));

  function fail(caught: unknown) {
    if (onAuthError(caught)) return;
    if (caught instanceof ApiClientError && GONE.has(caught.code)) return onDone(request.id, caught.message);
    haptic("error");
    setError(errorText(caught));
  }

  async function confirm() {
    setBusy("confirm");
    setError(null);
    try {
      const result = await confirmKey.run((idempotencyKey) =>
        counterApi<OperationResult>(`/api/v1/counter/requests/${request.id}/confirm`, { method: "POST", idempotencyKey, body: points ? { amount: value } : {} }),
      );
      haptic("success");
      const unlocked = result.card.rewardAvailable && !request.rewardAvailable ? ` · ${t("card.unlocked")}` : "";
      const vars = { name: request.firstName, balance: result.card.balance, goal: result.card.goal };
      onDone(request.id, t(points ? "requests.pointsAdded" : "requests.stampAdded", vars) + unlocked);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(null);
    }
  }

  async function reject() {
    setBusy("reject");
    setError(null);
    try {
      await rejectKey.run((idempotencyKey) => counterApi(`/api/v1/counter/requests/${request.id}/reject`, { method: "POST", idempotencyKey }));
      onDone(request.id, t("requests.rejected", { name: request.firstName }));
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(null);
    }
  }

  return (
    <li className="flex animate-fade-up flex-col gap-3 rounded-2xl bg-white/12 p-3 ring-1 ring-white/15 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{request.firstName}</p>
          <p className="text-sm text-white/70 tabular-nums">
            {request.balance} / {request.goal} {common(points ? "card.units.points" : "card.units.stamps", { count: request.goal })} · {timeLabel(request.createdAt, common)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="secondary" onClick={reject} loading={busy === "reject"} disabled={busy !== null}>
            {t("requests.reject")}
          </Button>
          {!points && (
            <Button onClick={confirm} loading={busy === "confirm"} disabled={busy !== null}>
              {t("requests.confirm")}
            </Button>
          )}
        </div>
      </div>
      {points && (
        <div className="flex gap-2">
          <Input
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              confirmKey.reset();
            }}
            inputMode="decimal"
            placeholder={t("requests.amountPlaceholder")}
            aria-label={t("requests.amountLabel", { name: request.firstName })}
            className="tabular-nums"
          />
          <Button onClick={confirm} loading={busy === "confirm"} disabled={busy !== null || !(value > 0)} className="shrink-0">
            {t("requests.confirm")}
          </Button>
        </div>
      )}
      {error && <p className="text-sm font-semibold text-warning">{error}</p>}
    </li>
  );
}
