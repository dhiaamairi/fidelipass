"use client";

import { useState, type FormEvent } from "react";
import { Alert, Badge, Button, Card, Field, Input, Skeleton, Switch } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { formatDate, hasFeature } from "@/lib/client/dashboard";
import { formatCents, type DashboardGiftCard, type GiftCardSettings, type GiftCardsOverview } from "@/lib/client/gift-cards";
import { useApiData } from "@/lib/client/use-api-data";
import { useT } from "@/lib/i18n/client";
import { formatGiftCode, GIFT_MAX_CENTS, GIFT_MAX_PRESETS, GIFT_MIN_CENTS, GIFT_VALIDITY, giftLastValidDay } from "@/lib/loyalty/gift-code";
import { useDashboard } from "../dashboard-context";
import { ProNotice } from "../pro-notice";

// Cartes cadeaux (offre Pro) : réglages de la vente au comptoir, totaux, dernières cartes, annulation.
export function GiftCardsView() {
  const t = useT("dashboard");
  const { account, readOnly, onAuthError } = useDashboard();
  const overview = useApiData<GiftCardsOverview>("/api/v1/dashboard/gift-cards", onAuthError);
  const pro = hasFeature(account, "gift_cards");
  const data = overview.data;
  const money = (cents: number) => formatCents(t.locale, cents);

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">{t("giftCards.title")}</h1>
        <p className="mt-1 max-w-2xl text-muted">{t("giftCards.intro")}</p>
      </div>
      {!pro && <ProNotice title={t("giftCards.proTitle")}>{t("giftCards.proText")}</ProNotice>}
      {overview.error ? (
        <Alert>{errorText(overview.error)}</Alert>
      ) : !data ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : (
        <>
          <Settings key={JSON.stringify(data.settings)} initial={data.settings} allowed={data.allowed} readOnly={readOnly} onSaved={overview.reload} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Total label={t("giftCards.totals.sold")} value={money(data.totals.soldCents)} hint={t("giftCards.totals.count", { count: data.totals.count })} />
            <Total label={t("giftCards.totals.redeemed")} value={money(data.totals.redeemedCents)} hint={t("giftCards.totals.redeemedHint")} />
            <Total label={t("giftCards.totals.outstanding")} value={money(data.totals.outstandingCents)} hint={t("giftCards.totals.outstandingHint")} />
            <Total label={t("giftCards.totals.expired")} value={money(data.totals.expiredCents)} hint={t("giftCards.totals.expiredHint")} />
          </div>
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-semibold">{t("giftCards.list")}</h2>
            {data.cards.length === 0 ? (
              <p className="text-muted">{t("giftCards.empty")}</p>
            ) : (
              <Card className="flex flex-col divide-y divide-line p-0">
                {data.cards.map((card) => (
                  <GiftCardRow key={card.id} card={card} onChanged={overview.reload} />
                ))}
              </Card>
            )}
          </section>
        </>
      )}
    </>
  );
}

function Total({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card className="flex flex-col gap-1">
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className={`font-bold tabular-nums ${value.length > 9 ? "text-2xl" : "text-3xl"}`}>{value}</p>
      <p className="text-xs text-muted">{hint}</p>
    </Card>
  );
}

// Montants saisis en euros entiers, séparés par des virgules, points-virgules ou espaces.
function parsePresets(raw: string): number[] | null {
  const parts = raw.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0 || parts.length > GIFT_MAX_PRESETS) return null;
  const cents = parts.map((part) => (/^\d+$/.test(part.replace(/€$/, "")) ? Number(part.replace(/€$/, "")) * 100 : NaN));
  return cents.every((value) => Number.isInteger(value) && value >= GIFT_MIN_CENTS && value <= GIFT_MAX_CENTS) ? cents : null;
}

function Settings({ initial, allowed, readOnly, onSaved }: { initial: GiftCardSettings; allowed: boolean; readOnly: boolean; onSaved: () => void }) {
  const t = useT("dashboard");
  const { onAuthError } = useDashboard();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [validity, setValidity] = useState(String(initial.validityMonths));
  const [presets, setPresets] = useState(initial.presets.map((cents) => String(cents / 100)).join(", "));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [saved, setSaved] = useState(false);

  const months = Number(validity);
  const validityOk = Number.isInteger(months) && months >= GIFT_VALIDITY.min && months <= GIFT_VALIDITY.max;
  const parsedPresets = parsePresets(presets);
  const changed =
    enabled !== initial.enabled || months !== initial.validityMonths || JSON.stringify(parsedPresets) !== JSON.stringify(initial.presets);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!validityOk || !parsedPresets) return;
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      await api("/api/v1/dashboard/gift-cards", { method: "PUT", body: { enabled, validityMonths: months, presets: parsedPresets } });
      setSaved(true);
      onSaved();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="flex max-w-2xl flex-col gap-4">
      <h2 className="text-xl font-semibold">{t("giftCards.settings")}</h2>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Switch
          label={t("giftCards.enabled")}
          hint={allowed ? t("giftCards.enabledHint") : t("giftCards.proOnly")}
          checked={enabled}
          onChange={setEnabled}
          disabled={readOnly || (!allowed && !enabled)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t("giftCards.validity")}
            hint={t("giftCards.validityHint", { min: GIFT_VALIDITY.min, max: GIFT_VALIDITY.max })}
            error={!validityOk ? t("giftCards.validityInvalid", { min: GIFT_VALIDITY.min, max: GIFT_VALIDITY.max }) : error?.fieldMessage("validityMonths")}
          >
            <Input value={validity} onChange={(e) => setValidity(e.target.value)} invalid={!validityOk} inputMode="numeric" className="tabular-nums sm:max-w-40" disabled={readOnly} />
          </Field>
          <Field
            label={t("giftCards.presets")}
            hint={t("giftCards.presetsHint", { max: GIFT_MAX_PRESETS })}
            error={!parsedPresets ? t("giftCards.presetsInvalid", { max: GIFT_MAX_PRESETS }) : error?.fieldMessage("presets")}
          >
            <Input value={presets} onChange={(e) => setPresets(e.target.value)} invalid={!parsedPresets} inputMode="numeric" placeholder="20, 30, 50" className="tabular-nums" disabled={readOnly} />
          </Field>
        </div>
        {error && !error.details.fields?.length && <Alert>{errorText(error)}</Alert>}
        {saved && <Alert tone="success">{t("giftCards.saved")}</Alert>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={loading} disabled={readOnly || !changed || !validityOk || !parsedPresets}>
            {t("giftCards.save")}
          </Button>
          <p className="text-sm text-muted">{t("giftCards.tip")}</p>
        </div>
      </form>
    </Card>
  );
}

const STATE_TONES = { active: "success", empty: "neutral", expired: "neutral", canceled: "danger" } as const;

function GiftCardRow({ card, onChanged }: { card: DashboardGiftCard; onChanged: () => void }) {
  const t = useT("dashboard");
  const { onAuthError } = useDashboard();
  const [confirming, setConfirming] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const money = (cents: number) => formatCents(t.locale, cents);
  const cancelable = card.state === "active" || card.state === "empty";

  // Annuler une carte reste possible même en lecture seule (carte perdue ou volée).
  async function cancel() {
    setCanceling(true);
    setError(null);
    try {
      await api("/api/v1/dashboard/gift-cards", { method: "PATCH", body: { id: card.id, canceled: true } });
      onChanged();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(errorText(caught));
      setCanceling(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 px-5 py-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            <span className="font-mono tracking-wider">{formatGiftCode(card.code)}</span>
            <Badge tone={STATE_TONES[card.state]}>{t(`giftCards.states.${card.state}`)}</Badge>
          </p>
          <p className="text-sm text-muted tabular-nums">
            {t("giftCards.row", { balance: money(card.balanceCents), initial: money(card.initialCents), date: formatDate(card.createdAt, t.locale) })}
            {" · "}
            {t("giftCards.until", { date: formatDate(giftLastValidDay(card.expiresAt).toISOString(), t.locale) })}
            {card.lastUsedAt ? ` · ${t("giftCards.lastUsed", { date: formatDate(card.lastUsedAt, t.locale) })}` : ""}
          </p>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
        {cancelable && !confirming && (
          <Button variant="secondary" className="shrink-0" onClick={() => setConfirming(true)}>
            {t("giftCards.cancel")}
          </Button>
        )}
      </div>
      {confirming && (
        <div className="flex animate-fade-up flex-col gap-3 rounded-xl bg-danger-soft p-3 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm font-semibold text-danger">{t("giftCards.cancelConfirm", { amount: money(card.balanceCents) })}</p>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={canceling}>
              {t("giftCards.cancelNo")}
            </Button>
            <Button variant="danger" onClick={() => void cancel()} loading={canceling}>
              {t("giftCards.cancelYes")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
