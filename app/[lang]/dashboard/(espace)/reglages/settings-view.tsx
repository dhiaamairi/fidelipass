"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Alert, Badge, Button, Card, Field, Input } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { hasFeature, INTEGRATIONS, type Account } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useT } from "@/lib/i18n/client";
import { useDashboard } from "../dashboard-context";

const noSubscription = () => () => {};

export function SettingsView() {
  const t = useT("dashboard");
  const { account, readOnly, reloadAccount, onAuthError } = useDashboard();
  const [name, setName] = useState(account.merchant.name);
  const [email, setEmail] = useState(account.merchant.ownerEmail);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = name.trim() !== account.merchant.name || email.trim().toLowerCase() !== account.merchant.ownerEmail;
  // Adresse complète seulement dans le navigateur (pas d'écart entre le rendu serveur et client).
  const origin = useSyncExternalStore(noSubscription, () => window.location.origin, () => "");
  const signupUrl = `${origin}/${account.merchant.slug}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!dirty || readOnly) return;
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      await api("/api/v1/dashboard/account", { method: "PATCH", body: { name: name.trim(), ownerEmail: email.trim() } });
      setSaved(true);
      reloadAccount();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">{t("settings.title")}</h1>
        <p className="mt-1 text-muted">{t("settings.intro")}</p>
      </div>

      <Card className="flex max-w-2xl flex-col gap-5">
        <h2 className="text-xl font-semibold">{t("settings.myBusiness")}</h2>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Field label={t("settings.name")} hint={t("settings.nameHint")} error={error?.fieldMessage("name")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} disabled={readOnly} />
          </Field>
          <Field label={t("settings.email")} hint={t("settings.emailHint")} error={error?.fieldMessage("ownerEmail")}>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" disabled={readOnly} />
          </Field>
          {error && !error.fieldMessage("name") && !error.fieldMessage("ownerEmail") && <Alert>{errorText(error)}</Alert>}
          {saved && <Alert tone="success">{t("settings.saved")}</Alert>}
          <div>
            <Button type="submit" loading={loading} disabled={!dirty || readOnly || name.trim().length < 2}>
              {t("settings.save")}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="flex max-w-2xl flex-col gap-3">
        <h2 className="text-xl font-semibold">{t("settings.signupTitle")}</h2>
        <p className="text-sm text-muted">{t("settings.signupText")}</p>
        <p className="rounded-xl bg-fill px-3 py-2 font-mono text-sm break-all">{signupUrl}</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/affiche" className="inline-flex h-10 items-center rounded-full bg-fill px-4 text-sm font-semibold hover:bg-fill-strong">
            {t("settings.poster")}
          </Link>
          <Link href="/dashboard/appareils" className="inline-flex h-10 items-center rounded-full bg-fill px-4 text-sm font-semibold hover:bg-fill-strong">
            {t("settings.stores")}
          </Link>
        </div>
      </Card>

      <ReviewsCard />

      <Card className="flex max-w-2xl flex-col gap-3">
        <h2 className="text-xl font-semibold">{t("settings.dataTitle")}</h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted">
          <li>
            {t.rich("settings.dataExport", {
              link: (text) => (
                <Link href="/dashboard/clients" className="text-brand hover:underline">
                  {text}
                </Link>
              ),
            })}
          </li>
          <li>{t("settings.dataErase")}</li>
          <li>{t("settings.dataPurge")}</li>
        </ul>
        <Link href="/confidentialite" className="text-sm font-medium text-brand hover:underline">
          {t("settings.privacy")}
        </Link>
      </Card>

      <IntegrationsCard integrations={account.integrations} />
    </>
  );
}

// Services extérieurs de la plateforme : ce qui est branché sur ce serveur, ce que chacun permet.
// Avis Google (offre Pro) : le lien « Demander des avis » de la fiche Google du commerce.
function ReviewsCard() {
  const t = useT("dashboard");
  const { account, readOnly, onAuthError } = useDashboard();
  const settings = useApiData<{ url: string | null; allowed: boolean }>("/api/v1/dashboard/reviews", onAuthError);
  const allowed = hasFeature(account, "reviews");
  const [draft, setDraft] = useState<string | null>(null); // null : pas encore modifié, on montre le lien enregistré
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [saved, setSaved] = useState(false);
  const stored = settings.data?.url ?? "";
  const value = draft ?? stored;

  async function save(url: string | null) {
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      await api("/api/v1/dashboard/reviews", { method: "PUT", body: { url } });
      setDraft(null);
      setSaved(true);
      settings.reload();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="flex max-w-2xl flex-col gap-3">
      <h2 className="text-xl font-semibold">{t("settings.reviews.title")}</h2>
      <p className="text-sm text-muted">{t("settings.reviews.text")}</p>
      {!allowed && !stored ? (
        <p className="text-sm font-medium text-brand">
          <Link href="/dashboard/abonnement" className="hover:underline">
            {t("settings.reviews.pro")}
          </Link>
        </p>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save(value.trim() || null);
          }}
          className="flex flex-col gap-3"
          noValidate
        >
          <Field label={t("settings.reviews.label")} hint={t("settings.reviews.hint")} error={error?.fieldMessage("url")}>
            <Input
              type="url"
              inputMode="url"
              value={value}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="https://g.page/r/…/review"
              maxLength={500}
              disabled={readOnly || !allowed}
            />
          </Field>
          {error && !error.fieldMessage("url") && <Alert>{errorText(error)}</Alert>}
          {saved && <Alert tone="success">{t("settings.reviews.saved")}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={loading} disabled={readOnly || !allowed || value.trim() === stored}>
              {t("settings.reviews.save")}
            </Button>
            {stored && (
              <Button variant="ghost" onClick={() => void save(null)} disabled={loading}>
                {t("settings.reviews.remove")}
              </Button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}

function IntegrationsCard({ integrations }: { integrations: Account["integrations"] }) {
  const t = useT("dashboard");
  const missing = INTEGRATIONS.filter((id) => !integrations[id]);
  return (
    <Card className="flex max-w-2xl flex-col gap-3">
      <div>
        <h2 className="text-xl font-semibold">{t("settings.servicesTitle")}</h2>
        <p className="text-sm text-muted">{missing.length === 0 ? t("settings.servicesAll") : t("settings.servicesSome")}</p>
      </div>
      <ul className="divide-y divide-line">
        {INTEGRATIONS.map((id) => (
          <li key={id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-medium">{t(`settings.integrations.${id}.name`)}</p>
              <p className="text-sm text-muted">{t(`settings.integrations.${id}.enables`)}</p>
              {!integrations[id] && <p className="mt-0.5 text-xs text-muted">{t("settings.toConnectWith", { provider: t(`settings.integrations.${id}.provider`) })}</p>}
            </div>
            {integrations[id] ? <Badge tone="success">{t("settings.connected")}</Badge> : <Badge tone="danger">{t("settings.notConnected")}</Badge>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
