"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { ApiClientError, errorText } from "@/lib/client/api";
import { counterApi, type CounterEnrollResult } from "@/lib/client/counter";
import { useIdempotencyKey } from "./use-idempotency-key";
import type { ScreenProps } from "./counter-app";

// Inscription par l'employé (client sans smartphone ou pressé). Consentement demandé oralement.
export function EnrollScreen({ navigate, onAuthError }: ScreenProps) {
  const [firstName, setFirstName] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false); // jamais coché par défaut (RGPD)
  const [error, setError] = useState<ApiClientError | string | null>(null);
  const [loading, setLoading] = useState(false);
  const key = useIdempotencyKey();

  async function submit(event: FormEvent) {
    event.preventDefault();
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
      navigate({
        name: "card",
        cardToken: result.cardToken,
        method: "phone",
        notice:
          result.status === "existing"
            ? `${result.card.firstName} avait déjà une carte : la voici.`
            : `Carte créée pour ${result.card.firstName}. Pour l'avoir dans son téléphone, il scanne l'affiche du commerce puis « J'ai déjà une carte ».`,
      });
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : errorText(caught));
      setLoading(false);
    }
  }

  const apiError = error instanceof ApiClientError ? error : null;
  const fieldError = apiError?.details.fields?.some((f) => f.path === "firstName" || f.path === "phone");
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <h1 className="text-xl font-bold">Nouveau client</h1>
        <Field label="Prénom" error={apiError?.fieldMessage("firstName")}>
          <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="off" maxLength={50} autoFocus />
        </Field>
        <Field label="Téléphone" error={apiError?.fieldMessage("phone")}>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="off" placeholder="06 12 34 56 78" />
        </Field>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 accent-brand" />
          <span>Le client accepte de recevoir les offres du commerce sur sa carte (demandez-lui).</span>
        </label>
        {error && !fieldError && <Alert>{typeof error === "string" ? error : errorText(error)}</Alert>}
        <Button type="submit" size="lg" loading={loading} disabled={!firstName.trim() || phone.trim().length < 6}>
          Créer la carte
        </Button>
        <Button type="button" variant="ghost" onClick={() => navigate({ name: "scan" })}>
          Retour
        </Button>
      </form>
    </Card>
  );
}
