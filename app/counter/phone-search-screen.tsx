"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { ApiClientError, errorText } from "@/lib/client/api";
import { counterApi } from "@/lib/client/counter";
import type { ScreenProps } from "./counter-app";

// Client sans son téléphone : recherche exacte par numéro (le serveur ne renvoie jamais le numéro).
export function PhoneSearchScreen({ navigate, onAuthError }: ScreenProps) {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<ApiClientError | string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const found = await counterApi<{ firstName: string; cardToken: string }>("/api/v1/counter/customers/search", {
        method: "POST",
        body: { phone },
      });
      navigate({ name: "card", cardToken: found.cardToken, method: "phone" });
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : errorText(caught));
      setLoading(false);
    }
  }

  const fieldError = error instanceof ApiClientError ? error.fieldMessage("phone") : undefined;
  const notFound = error instanceof ApiClientError && error.code === "CUSTOMER_NOT_FOUND";
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <h1 className="text-xl font-bold">Retrouver un client</h1>
        <Field label="Numéro de téléphone du client" error={fieldError}>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="off" placeholder="06 12 34 56 78" autoFocus />
        </Field>
        {error && !fieldError && <Alert tone={notFound ? "warning" : "danger"}>{typeof error === "string" ? error : errorText(error)}</Alert>}
        {notFound && (
          <Button type="button" variant="secondary" onClick={() => navigate({ name: "enroll" })}>
            Inscrire ce client
          </Button>
        )}
        <Button type="submit" size="lg" loading={loading} disabled={phone.trim().length < 6}>
          Rechercher
        </Button>
        <Button type="button" variant="ghost" onClick={() => navigate({ name: "scan" })}>
          Retour
        </Button>
      </form>
    </Card>
  );
}
