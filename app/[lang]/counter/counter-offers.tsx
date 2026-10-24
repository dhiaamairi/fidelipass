"use client";

import { useState } from "react";
import { CheckIcon, SparklesIcon } from "@/components/icons";
import { Alert, Button } from "@/components/ui";
import { errorText } from "@/lib/client/api";
import { counterApi, type CounterCardSheet } from "@/lib/client/counter";
import { haptic } from "@/lib/client/haptics";
import { useLocale, useT } from "@/lib/i18n/client";
import { formatDate } from "@/lib/i18n/format";
import { useIdempotencyKey } from "./use-idempotency-key";

// Offres limitées en cours sur la fiche du comptoir : l'employé valide celle que le client demande.
// Pas de validation hors ligne : une offre à usage unique doit être vérifiée par le serveur.
export function CounterOffers({
  cardToken,
  offers,
  online,
  onUsed,
  onAuthError,
}: {
  cardToken: string;
  offers: NonNullable<CounterCardSheet["offers"]>;
  online: boolean;
  onUsed: () => void;
  onAuthError: (error: unknown) => boolean;
}) {
  const t = useT("counter");
  const locale = useLocale();
  const key = useIdempotencyKey();
  const [busy, setBusy] = useState<string | null>(null);
  const [validated, setValidated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (offers.length === 0) return null;

  async function use(offerId: string) {
    setBusy(offerId);
    setError(null);
    setValidated(null);
    try {
      await key.run((idempotencyKey) => counterApi("/api/v1/counter/offers/use", { method: "POST", body: { cardToken, offerId }, idempotencyKey }));
      haptic("success");
      setValidated(offerId);
      onUsed();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(errorText(caught));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mt-2">
      <h3 className="mb-1.5 flex items-center gap-1.5 px-1 text-xs font-semibold tracking-wide text-muted uppercase">
        <SparklesIcon className="size-4 text-brand" />
        {t("offers.title")}
      </h3>
      <ul className="divide-y divide-line rounded-2xl bg-fill px-4">
        {offers.map((offer) => (
          <li key={offer.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-medium">{offer.title}</p>
              <p className="text-xs text-muted">
                {offer.details ? `${offer.details} · ` : ""}
                {t("offers.until", { date: formatDate(locale, offer.endsAt, { day: "numeric", month: "short" }) })}
              </p>
            </div>
            {validated === offer.id ? (
              <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-success">
                <CheckIcon className="size-4" />
                {t("offers.done")}
              </span>
            ) : offer.used ? (
              <span className="shrink-0 text-sm text-muted">{t("offers.used")}</span>
            ) : (
              <Button variant="secondary" className="shrink-0" onClick={() => void use(offer.id)} loading={busy === offer.id} disabled={!online || busy !== null}>
                {t("offers.use")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!online && <p className="mt-1 px-1 text-xs text-muted">{t("offers.offline")}</p>}
      {error && (
        <div className="mt-2">
          <Alert>{error}</Alert>
        </div>
      )}
    </section>
  );
}
