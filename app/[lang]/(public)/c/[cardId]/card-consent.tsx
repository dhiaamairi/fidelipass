"use client";

import { useState } from "react";
import { Alert, Card, Switch } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import { useT } from "@/lib/i18n/client";

// Offres du commerce (relances, anniversaire, campagnes) : le client retire ou redonne son accord
// d'un geste, aussi simplement qu'il l'a donné à l'inscription. Les messages de sa carte
// (récompense prête, code pour la retrouver) ne dépendent pas de cet accord.
export function CardConsent({ initial, merchantName }: { initial: boolean; merchantName: string }) {
  const t = useT("public");
  const [marketing, setMarketing] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: boolean) {
    setSaving(true);
    setError(null);
    setMarketing(next);
    try {
      await api<{ marketing: boolean }>("/api/v1/public/me/consent", { method: "POST", body: { marketing: next } });
    } catch (caught) {
      setMarketing(!next);
      setError(errorText(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="flex flex-col gap-2">
      <Switch
        label={t("card.consent.label", { merchant: merchantName })}
        hint={marketing ? t("card.consent.on") : t("card.consent.off")}
        checked={marketing}
        onChange={(next) => void change(next)}
        disabled={saving}
      />
      {error && <Alert>{error}</Alert>}
    </Card>
  );
}
