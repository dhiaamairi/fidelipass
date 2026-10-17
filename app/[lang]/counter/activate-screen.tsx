"use client";

import { useState, type FormEvent } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import { useT } from "@/lib/i18n/client";

// Première ouverture sur une tablette : le patron affiche un code d'appairage dans son tableau de bord.
export function ActivateScreen({ notice, onActivated }: { notice: string | null; onActivated: (deviceToken: string) => void }) {
  const t = useT("counter");
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await api<{ deviceToken: string }>("/api/v1/devices/activate", {
        method: "POST",
        body: { pairingCode: code, label: label.trim() || undefined },
      });
      onActivated(result.deviceToken);
    } catch (caught) {
      setError(errorText(caught));
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-10">
      <div className="text-center">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t("brand")}</p>
        <h1 className="mt-2 text-3xl font-bold">{t("activate.title")}</h1>
        <p className="mt-2 text-muted">{t("activate.body")}</p>
      </div>
      {notice && <Alert tone="warning">{notice}</Alert>}
      <Card>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <Field label={t("activate.code")}>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="h-14 text-center font-mono text-2xl tracking-[0.3em]"
              maxLength={32}
              autoFocus
            />
          </Field>
          <Field label={t("activate.deviceName")} hint={t("activate.deviceNameHint")}>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} />
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" size="lg" loading={loading} disabled={code.trim().length < 4}>
            {t("activate.submit")}
          </Button>
        </form>
      </Card>
      <LanguageSwitcher className="self-center" />
    </main>
  );
}
