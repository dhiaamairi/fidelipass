"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { CheckIcon, ShareIcon } from "@/components/icons";
import { QrCode } from "@/components/loyalty-card";
import { SheetHeader } from "@/components/sheet";
import { Alert, Button, Field, Input, PRESSABLE } from "@/components/ui";
import { errorText } from "@/lib/client/api";
import { counterApi } from "@/lib/client/counter";
import { formatCents, parseEuros, type CounterGiftSettings, type GiftSaleResult } from "@/lib/client/gift-cards";
import { haptic } from "@/lib/client/haptics";
import { isNetworkError } from "@/lib/client/offline";
import { useLocale, useT } from "@/lib/i18n/client";
import { formatDate } from "@/lib/i18n/format";
import { formatGiftCode, GIFT_MAX_CENTS, GIFT_MIN_CENTS, giftLastValidDay, isGiftCode, normalizeGiftCode } from "@/lib/loyalty/gift-code";
import { useIdempotencyKey } from "./use-idempotency-key";

const noSubscribe = () => () => {};

// Cartes cadeaux au comptoir : vendre une carte payée en caisse (le client scanne le QR pour la
// garder sur son téléphone), ou ouvrir une carte par son code. Jamais de vente hors ligne.
export function GiftSalePanel({
  settings,
  online,
  onOpen,
  onAuthError,
}: {
  settings: CounterGiftSettings;
  online: boolean;
  onOpen: (code: string) => void;
  onAuthError: (error: unknown) => boolean;
}) {
  const t = useT("counter");
  return (
    <>
      <SheetHeader title={t("gift.salesTitle")} subtitle={settings.sell ? t("gift.salesSubtitle") : t("gift.useIntro")} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
        <div className="flex flex-col gap-6">
          {settings.sell && <SellGiftCard settings={settings} online={online} onOpen={onOpen} onAuthError={onAuthError} />}
          <OpenByCode onOpen={onOpen} withTitle={settings.sell} />
        </div>
      </div>
    </>
  );
}

function SellGiftCard({
  settings,
  online,
  onOpen,
  onAuthError,
}: {
  settings: CounterGiftSettings;
  online: boolean;
  onOpen: (code: string) => void;
  onAuthError: (error: unknown) => boolean;
}) {
  const t = useT("counter");
  const locale = useLocale();
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const [preset, setPreset] = useState<number | null>(settings.presets[0] ?? null);
  const [custom, setCustom] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sold, setSold] = useState<GiftSaleResult | null>(null);
  const [copied, setCopied] = useState(false);
  const saleKey = useIdempotencyKey();
  const money = (cents: number) => formatCents(locale, cents);

  const amountCents = custom.trim() ? parseEuros(custom) : preset;
  const valid = amountCents !== null && amountCents >= GIFT_MIN_CENTS && amountCents <= GIFT_MAX_CENTS;

  // Autre montant : ce n'est plus un nouvel essai de la même vente.
  function choose(next: { preset: number | null; custom: string }) {
    setPreset(next.preset);
    setCustom(next.custom);
    setConfirming(false);
    setError(null);
    saleKey.reset();
  }

  async function sell() {
    if (!valid || amountCents === null) return;
    setBusy(true);
    setError(null);
    try {
      const result = await saleKey.run((idempotencyKey) =>
        counterApi<GiftSaleResult>("/api/v1/counter/gift-cards", { method: "POST", body: { amountCents }, idempotencyKey }),
      );
      haptic("success");
      setSold(result);
      setConfirming(false);
    } catch (caught) {
      if (onAuthError(caught)) return;
      haptic("error");
      setError(isNetworkError(caught) ? t("gift.offlineSell") : errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  if (sold) {
    const link = sold.url ?? `${origin}${sold.path}`;
    const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
    return (
      <section className="flex flex-col items-center gap-4 text-center">
        <Alert tone="success">{t("gift.sold", { amount: money(sold.giftCard.initialCents) })}</Alert>
        {origin || sold.url ? (
          <div className="w-full max-w-64">
            <QrCode value={link} label={t("gift.qrLabel")} />
          </div>
        ) : null}
        <p className="font-semibold">{t("gift.scanToKeep")}</p>
        <div>
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t("gift.code")}</p>
          <p className="font-mono text-2xl font-bold tracking-widest">{formatGiftCode(sold.giftCard.code)}</p>
          <p className="text-sm text-muted first-letter:uppercase">{t("gift.validUntil", { date: formatDate(locale, giftLastValidDay(sold.giftCard.expiresAt), { dateStyle: "long" }) })}</p>
        </div>
        <div className="flex w-full flex-wrap justify-center gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(link).then(
                () => setCopied(true),
                () => setCopied(false),
              );
            }}
          >
            {copied && <CheckIcon className="size-4" />}
            {copied ? t("gift.copied") : t("gift.copy")}
          </Button>
          {canShare && (
            <Button variant="secondary" onClick={() => void navigator.share({ title: t("gift.title"), url: link }).catch(() => {})}>
              <ShareIcon className="size-4" />
              {t("gift.share")}
            </Button>
          )}
          <Button variant="secondary" onClick={() => onOpen(sold.giftCard.code)}>
            {t("gift.open")}
          </Button>
        </div>
        <Button
          variant="ghost"
          onClick={() => {
            setSold(null);
            setCopied(false);
            choose({ preset: settings.presets[0] ?? null, custom: "" });
          }}
        >
          {t("gift.another")}
        </Button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      {settings.presets.length > 0 && (
        <div className="grid grid-cols-3 gap-3" role="group" aria-label={t("gift.presets")}>
          {settings.presets.map((cents) => {
            const selected = !custom.trim() && preset === cents;
            return (
              <button
                key={cents}
                type="button"
                aria-pressed={selected}
                onClick={() => choose({ preset: cents, custom: "" })}
                className={`h-14 rounded-2xl text-lg font-semibold tabular-nums ${selected ? "bg-brand text-on-brand" : "bg-fill hover:bg-fill-strong"} ${PRESSABLE}`}
              >
                {formatCents(locale, cents, { compact: true })}
              </button>
            );
          })}
        </div>
      )}
      <Field label={t("gift.otherAmount")} error={custom.trim() && !valid ? t("gift.amountRange") : null}>
        <Input
          value={custom}
          onChange={(e) => choose({ preset, custom: e.target.value })}
          invalid={Boolean(custom.trim()) && !valid}
          inputMode="decimal"
          placeholder={t("card.amountPlaceholder")}
          className="tabular-nums"
        />
      </Field>
      <p className="text-sm text-muted">{t("gift.validity", { count: settings.validityMonths })}</p>
      {error && <Alert>{error}</Alert>}
      {confirming && valid && amountCents !== null ? (
        <div className="flex animate-fade-up flex-col gap-3 rounded-2xl bg-success-soft p-4">
          <p className="font-semibold text-success">{t("gift.paidQuestion", { amount: money(amountCents) })}</p>
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)} disabled={busy}>
              {t("gift.notYet")}
            </Button>
            <Button className="flex-1" onClick={sell} loading={busy} disabled={!online}>
              {t("gift.paidConfirm")}
            </Button>
          </div>
        </div>
      ) : (
        <Button size="lg" onClick={() => setConfirming(true)} disabled={!valid || !online}>
          {valid && amountCents !== null ? t("gift.sell", { amount: money(amountCents) }) : t("gift.sellDefault")}
        </Button>
      )}
      {!online && <p className="px-1 text-xs text-muted">{t("gift.offlineSell")}</p>}
    </section>
  );
}

// Carte cadeau sur papier, ou QR illisible : on tape son code.
function OpenByCode({ onOpen, withTitle }: { onOpen: (code: string) => void; withTitle: boolean }) {
  const t = useT("counter");
  const [code, setCode] = useState("");
  const [touched, setTouched] = useState(false);
  const normalized = normalizeGiftCode(code);
  const invalid = !isGiftCode(normalized);

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!invalid) onOpen(normalized);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 border-t border-line pt-5 first:border-t-0 first:pt-0" noValidate>
      {withTitle && (
        <div>
          <h3 className="font-semibold">{t("gift.useTitle")}</h3>
          <p className="text-sm text-muted">{t("gift.useIntro")}</p>
        </div>
      )}
      <Field label={t("gift.code")} error={touched && invalid ? t("gift.codeInvalid") : null}>
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onBlur={() => setTouched(Boolean(code.trim()))}
          invalid={touched && invalid}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="ABCDE-FGHJK"
          className="font-mono text-lg tracking-widest uppercase"
        />
      </Field>
      <Button type="submit" variant={withTitle ? "secondary" : "primary"} disabled={invalid}>
        {t("gift.openCode")}
      </Button>
    </form>
  );
}
