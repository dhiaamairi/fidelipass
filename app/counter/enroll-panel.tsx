"use client";

import { useState, type FormEvent } from "react";
import { SheetHeader } from "@/components/sheet";
import { Alert, Button, Field, Input } from "@/components/ui";
import { ApiClientError, errorText } from "@/lib/client/api";
import { counterApi, type CounterEnrollResult } from "@/lib/client/counter";
import { firstNameError, phoneError } from "@/lib/client/validation";
import { useIdempotencyKey } from "./use-idempotency-key";

// Inscription par l'employé (client sans smartphone ou pressé). Consentement demandé oralement.
export function EnrollPanel({
  onCreated,
  onAuthError,
}: {
  onCreated: (cardToken: string, notice: string) => void;
  onAuthError: (error: unknown) => boolean;
}) {
  const [firstName, setFirstName] = useState("");
  const [phone, setPhone] = useState("");
  const [touched, setTouched] = useState({ firstName: false, phone: false });
  const [consent, setConsent] = useState(false); // jamais coché par défaut (RGPD)
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);
  const key = useIdempotencyKey();

  const firstNameIssue = error?.fieldMessage("firstName") ?? (touched.firstName ? firstNameError(firstName) : null);
  const phoneIssue = error?.fieldMessage("phone") ?? (touched.phone ? phoneError(phone) : null);
  const ready = !firstNameError(firstName) && !phoneError(phone);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched({ firstName: true, phone: true });
    if (!ready) return;
    setLoading(true);
    setError(null);
    try {
      const result = await key.run((idempotencyKey) =>
        counterApi<CounterEnrollResult>("/api/v1/counter/enrollments", {
          method: "POST",
          body: { firstName, phone, consentMarketing: consent },
          idempotencyKey,
        }),
      );
      onCreated(
        result.cardToken,
        result.status === "existing"
          ? `${result.card.firstName} avait déjà une carte : la voici.`
          : `Carte créée pour ${result.card.firstName}. Pour l'avoir dans son téléphone : scanner l'affiche du commerce, puis « J'ai déjà une carte ».`,
      );
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
      setLoading(false);
    }
  }

  const fieldError = error?.details.fields?.some((f) => f.path === "firstName" || f.path === "phone");
  return (
    <>
      <SheetHeader title="Nouveau client" subtitle="Inscription au comptoir." />
      <form onSubmit={submit} className="flex flex-col gap-4 overflow-y-auto px-5 pb-6" noValidate>
        <Field label="Prénom" error={firstNameIssue}>
          <Input
            value={firstName}
            onChange={(e) => {
              setFirstName(e.target.value);
              setError(null);
            }}
            onBlur={() => setTouched((t) => ({ ...t, firstName: true }))}
            invalid={Boolean(firstNameIssue)}
            autoComplete="off"
            maxLength={50}
            autoFocus
          />
        </Field>
        <Field label="Téléphone" error={phoneIssue}>
          <Input
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setError(null);
            }}
            onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
            invalid={Boolean(phoneIssue)}
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="06 12 34 56 78"
            className="tabular-nums"
          />
        </Field>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-brand" />
          <span>Le client accepte de recevoir les offres du commerce sur sa carte (demandez-lui).</span>
        </label>
        {error && !fieldError && <Alert>{errorText(error)}</Alert>}
        <Button type="submit" size="lg" loading={loading} disabled={!ready}>
          Créer la carte
        </Button>
      </form>
    </>
  );
}
