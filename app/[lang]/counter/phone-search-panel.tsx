"use client";

import { useState, type FormEvent } from "react";
import { SheetHeader } from "@/components/sheet";
import { Alert, Button, Field, Input } from "@/components/ui";
import { ApiClientError, errorText } from "@/lib/client/api";
import { counterApi } from "@/lib/client/counter";
import { phoneError } from "@/lib/client/validation";
import { useT } from "@/lib/i18n/client";

// Client sans son téléphone : recherche exacte par numéro (le serveur ne renvoie jamais le numéro).
export function PhoneSearchPanel({
  onFound,
  onEnroll,
  onAuthError,
}: {
  onFound: (cardToken: string) => void;
  onEnroll: () => void;
  onAuthError: (error: unknown) => boolean;
}) {
  const t = useT("counter");
  const common = useT("common");
  const [phone, setPhone] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (phoneError(phone, common)) return;
    setLoading(true);
    setError(null);
    try {
      // Numéro dans le corps de la requête, jamais dans l'adresse (journaux de requêtes).
      const found = await counterApi<{ firstName: string; cardToken: string }>("/api/v1/counter/customers/search", { method: "POST", body: { phone } });
      onFound(found.cardToken);
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
      setLoading(false);
    }
  }

  const fieldError = error?.fieldMessage("phone") ?? (touched ? phoneError(phone, common) : null);
  const notFound = error?.code === "CUSTOMER_NOT_FOUND";
  return (
    <>
      <SheetHeader title={t("search.title")} subtitle={t("search.subtitle")} />
      <form onSubmit={submit} className="flex flex-col gap-4 overflow-y-auto px-5 pb-6" noValidate>
        <Field label={t("search.phone")} error={fieldError}>
          <Input
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setError(null);
            }}
            onBlur={() => setTouched(true)}
            invalid={Boolean(fieldError)}
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="06 12 34 56 78"
            className="text-lg tabular-nums"
            autoFocus
          />
        </Field>
        {notFound && (
          <Alert
            tone="warning"
            action={
              <Button variant="ghost" className="-my-2" onClick={onEnroll}>
                {t("search.enroll")}
              </Button>
            }
          >
            {t("search.notFound")}
          </Alert>
        )}
        {error && !notFound && !error.fieldMessage("phone") && <Alert>{errorText(error)}</Alert>}
        <Button type="submit" size="lg" loading={loading} disabled={Boolean(phoneError(phone, common))}>
          {t("search.submit")}
        </Button>
      </form>
    </>
  );
}
