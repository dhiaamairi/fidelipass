"use client";

import { useState, useSyncExternalStore } from "react";
import { CheckCircleIcon, ExclamationTriangleIcon } from "@/components/icons";
import { Alert, Button, Card, EmptyState } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import { useT } from "@/lib/i18n/client";

const noSubscribe = () => () => {};
const tokenFromHash = () => new URLSearchParams(location.hash.replace(/^#/, "")).get("t");

// Un toucher est demandé : un logiciel qui ouvre les liens des e-mails ne désinscrit personne.
export function Unsubscribe() {
  const t = useT("public");
  const token = useSyncExternalStore(noSubscribe, tokenFromHash, () => null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function confirm() {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const result = await api<{ merchant: string }>("/api/v1/public/email/unsubscribe", { method: "POST", body: { token } });
      setDone(result.merchant);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setLoading(false);
    }
  }

  if (done !== null) {
    return (
      <EmptyState icon={<CheckCircleIcon />} tone="success" title={t("unsubscribe.doneTitle")}>
        {t("unsubscribe.doneBody", { merchant: done })}
      </EmptyState>
    );
  }
  if (!token) {
    return (
      <EmptyState icon={<ExclamationTriangleIcon />} title={t("unsubscribe.invalidTitle")}>
        {t("unsubscribe.invalidBody")}
      </EmptyState>
    );
  }
  return (
    <Card className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t("unsubscribe.title")}</h1>
      <p className="text-muted">{t("unsubscribe.body")}</p>
      {error && <Alert>{error}</Alert>}
      <Button size="lg" onClick={confirm} loading={loading}>
        {t("unsubscribe.button")}
      </Button>
    </Card>
  );
}
