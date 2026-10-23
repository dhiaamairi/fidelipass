"use client";

import { useState, type FormEvent } from "react";
import { CheckCircleIcon } from "@/components/icons";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import type { CustomerCard } from "@/lib/client/card";
import { emailError } from "@/lib/client/validation";
import { useT } from "@/lib/i18n/client";

// E-mail du client depuis sa carte : donné (messages de la carte, code de récupération gratuit),
// ou retiré. Un client désinscrit le redonne pour recevoir à nouveau les e-mails.
export function CardEmail({ initial }: { initial: CustomerCard["email"] }) {
  const t = useT("public");
  const common = useT("common");
  const [saved, setSaved] = useState(initial?.optedOut ? null : (initial?.address ?? null));
  const [optedOut, setOptedOut] = useState(initial?.optedOut ?? false);
  const [value, setValue] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);
  const issue = error?.fieldMessage("email") ?? (touched ? emailError(value, common) : null);

  async function save(email: string | null) {
    setLoading(true);
    setError(null);
    try {
      const result = await api<{ email: string | null }>("/api/v1/public/me/email", { method: "POST", body: { email } });
      setSaved(result.email);
      setOptedOut(false);
      setValue("");
      setTouched(false);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!emailError(value, common)) void save(value.trim());
  }

  if (saved) {
    return (
      <p className="flex items-center gap-3 rounded-2xl bg-fill p-4 text-sm">
        <CheckCircleIcon className="size-5 shrink-0 text-success" />
        <span className="flex-1">{t("card.email.saved", { address: saved })}</span>
        <button type="button" onClick={() => void save(null)} disabled={loading} className="text-muted underline underline-offset-2">
          {t("card.email.remove")}
        </button>
      </p>
    );
  }
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <p>
          <strong className="block">{t("card.email.title")}</strong>
          <span className="text-sm text-muted">{optedOut ? t("card.email.optedOut") : t("card.email.body")}</span>
        </p>
        <Field label={t("card.email.label")} error={issue}>
          <Input
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            onBlur={() => setTouched(true)}
            invalid={Boolean(issue)}
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={254}
          />
        </Field>
        {error && !error.fieldMessage("email") && <Alert>{errorText(error)}</Alert>}
        <Button type="submit" variant="secondary" loading={loading}>
          {t("card.email.save")}
        </Button>
      </form>
    </Card>
  );
}
