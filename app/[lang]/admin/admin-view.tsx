"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Badge, Button, buttonClass, Card, Input, Skeleton } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { INTEGRATIONS } from "@/lib/client/dashboard";
import type { Integration } from "@/lib/system/integrations";
import { useApiData } from "@/lib/client/use-api-data";
import { useLocale, useT } from "@/lib/i18n/client";
import { formatDate, formatNumber } from "@/lib/i18n/format";

// Réponse de GET /api/v1/admin/overview (lib/admin/platform.ts), dates en ISO.
type Overview = {
  totals: { merchants: number; inTrial: number; trialEnded: number; paying: number; suspended: number; mrr: number; customers: number; visits30d: number };
  merchants: {
    id: string;
    name: string;
    slug: string;
    ownerEmail: string;
    createdAt: string;
    trialEndsAt: string;
    suspendedAt: string | null;
    plan: string | null;
    status: string | null;
    interval: string | null;
    customers: number;
    visits30d: number;
    lastActivityAt: string | null;
    inTrial: boolean;
  }[];
  integrations: Record<Integration, boolean>;
  outbox: { failed: { id: number; merchantId: string; kind: string; attempts: number; lastError: string | null; createdAt: string; retryable: boolean }[]; overdue: number };
};

const TOTALS = ["merchants", "inTrial", "trialEnded", "paying", "suspended", "mrr", "customers", "visits30d"] as const;

export function AdminView() {
  const t = useT("admin");
  const locale = useLocale();
  const overview = useApiData<Overview>("/api/v1/admin/overview");
  const [search, setSearch] = useState("");

  const code = overview.error instanceof ApiClientError ? overview.error.status : null;
  if (code === 401 || code === 403) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4 py-10">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <p className="text-muted">{code === 401 ? t("signIn") : t("forbidden")}</p>
        {code === 401 && (
          <Link href="/dashboard/connexion" className={`${buttonClass("primary")} self-start rounded-full px-5`}>
            {t("signInLink")}
          </Link>
        )}
      </main>
    );
  }

  const data = overview.data;
  const query = search.trim().toLowerCase();
  const merchants = (data?.merchants ?? []).filter(
    (m) => !query || m.name.toLowerCase().includes(query) || m.slug.includes(query) || m.ownerEmail.toLowerCase().includes(query),
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">{t("title")}</h1>
          <p className="mt-1 text-muted">{t("subtitle")}</p>
        </div>
        <Button variant="secondary" onClick={overview.reload}>
          {t("refresh")}
        </Button>
      </header>

      {overview.error && code !== 401 && code !== 403 && <Alert>{errorText(overview.error)}</Alert>}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {TOTALS.map((key) => (
          <Card key={key} className="flex flex-col gap-1">
            <p className="text-sm text-muted">{t(`totals.${key}`)}</p>
            {data ? (
              <p className="text-2xl font-bold tabular-nums">
                {key === "mrr" ? t("mrrValue", { amount: formatNumber(locale, data.totals.mrr) }) : formatNumber(locale, data.totals[key])}
              </p>
            ) : (
              <Skeleton className="h-8 w-16" />
            )}
          </Card>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{t("merchants.title")}</h2>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("merchants.search")} className="sm:max-w-sm" aria-label={t("merchants.search")} />
        </div>
        {!data ? (
          <Skeleton className="h-40 w-full rounded-2xl" />
        ) : merchants.length === 0 ? (
          <p className="text-muted">{t("merchants.empty")}</p>
        ) : (
          <Card className="flex flex-col divide-y divide-line p-0">
            {merchants.map((merchant) => (
              <MerchantRow key={merchant.id} merchant={merchant} onChanged={overview.reload} />
            ))}
          </Card>
        )}
      </section>

      <Health data={data} onChanged={overview.reload} />
    </main>
  );
}

function MerchantRow({ merchant, onChanged }: { merchant: Overview["merchants"][number]; onChanged: () => void }) {
  const t = useT("admin");
  const common = useT("common");
  const locale = useLocale();
  const [trialDate, setTrialDate] = useState(merchant.trialEndsAt.slice(0, 10));
  const [busy, setBusy] = useState<"trial" | "suspend" | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const day = (iso: string) => formatDate(locale, iso, { day: "numeric", month: "short", year: "numeric" });

  async function patch(body: Record<string, unknown>, kind: "trial" | "suspend") {
    setBusy(kind);
    setMessage(null);
    try {
      await api("/api/v1/admin/merchants", { method: "PATCH", body: { id: merchant.id, ...body } });
      setMessage({ tone: "success", text: t("merchants.saved") });
      onChanged();
    } catch (caught) {
      setMessage({ tone: "danger", text: errorText(caught) });
    } finally {
      setBusy(null);
    }
  }

  // Prolongation à partir de la fin d'essai actuelle, ou d'aujourd'hui si elle est passée.
  function extend() {
    const base = Math.max(Date.now(), new Date(merchant.trialEndsAt).getTime());
    void patch({ trialEndsAt: new Date(base + 15 * 86_400_000).toISOString() }, "trial");
  }

  const subscription = merchant.status
    ? `${common.dynamic(`labels.plans.${merchant.plan}`) ?? merchant.plan} · ${common.dynamic(`labels.subscriptionStatus.${merchant.status}`) ?? merchant.status}`
    : merchant.inTrial
      ? t("merchants.inTrial", { date: day(merchant.trialEndsAt) })
      : t("merchants.trialEnded", { date: day(merchant.trialEndsAt) });

  return (
    <div className="flex flex-col gap-3 px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {merchant.name}
            <Badge tone={merchant.status === "active" ? "success" : "neutral"}>{subscription}</Badge>
            {merchant.suspendedAt && <Badge tone="danger">{t("merchants.suspended")}</Badge>}
          </p>
          <p className="text-sm text-muted">
            {merchant.ownerEmail} · {t("merchants.created", { date: day(merchant.createdAt) })}
          </p>
          <p className="text-sm text-muted">
            {t("merchants.customers", { count: merchant.customers })} · {t("merchants.visits", { count: merchant.visits30d })} ·{" "}
            {merchant.lastActivityAt ? t("merchants.lastActivity", { date: day(merchant.lastActivityAt) }) : t("merchants.noActivity")}
          </p>
        </div>
        <a href={`/${merchant.slug}`} target="_blank" rel="noreferrer" className="text-sm font-medium text-brand hover:underline">
          {t("merchants.open")} /{merchant.slug}
        </a>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!merchant.status && (
          <>
            <Button variant="secondary" onClick={extend} loading={busy === "trial"}>
              {t("merchants.extend")}
            </Button>
            <Input type="date" value={trialDate} onChange={(e) => setTrialDate(e.target.value)} className="w-auto" aria-label={t("merchants.trialDate")} />
            <Button
              variant="ghost"
              onClick={() => void patch({ trialEndsAt: new Date(`${trialDate}T23:59:00`).toISOString() }, "trial")}
              disabled={!trialDate || busy !== null}
            >
              {t("merchants.saveTrial")}
            </Button>
          </>
        )}
        {merchant.suspendedAt ? (
          <Button variant="secondary" onClick={() => void patch({ suspended: false }, "suspend")} loading={busy === "suspend"}>
            {t("merchants.unsuspend")}
          </Button>
        ) : (
          <Button
            variant="ghost"
            onClick={() => {
              if (window.confirm(t("merchants.suspendConfirm", { name: merchant.name }))) void patch({ suspended: true }, "suspend");
            }}
            loading={busy === "suspend"}
          >
            {t("merchants.suspend")}
          </Button>
        )}
      </div>
      {message && <p className={`text-sm ${message.tone === "success" ? "text-success" : "text-danger"}`}>{message.text}</p>}
    </div>
  );
}

function Health({ data, onChanged }: { data: Overview | null; onChanged: () => void }) {
  const t = useT("admin");
  const dashboard = useT("dashboard");
  const locale = useLocale();
  const [retried, setRetried] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function retry(event: { id: number; merchantId: string }) {
    setError(null);
    try {
      await api("/api/v1/admin/outbox/retry", { method: "POST", body: { id: event.id, merchantId: event.merchantId } });
      setRetried((list) => [...list, event.id]);
      onChanged();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{t("health.title")}</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-2">
          <h3 className="font-semibold">{t("health.integrations")}</h3>
          <ul className="flex flex-col divide-y divide-line">
            {INTEGRATIONS.map((id) => (
              <li key={id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{dashboard(`settings.integrations.${id}.name`)}</span>
                {data ? <Badge tone={data.integrations[id] ? "success" : "danger"}>{data.integrations[id] ? t("health.on") : t("health.off")}</Badge> : <Skeleton className="h-5 w-16" />}
              </li>
            ))}
          </ul>
        </Card>
        <Card className="flex flex-col gap-2">
          <h3 className="font-semibold">{t("health.outbox")}</h3>
          {data && data.outbox.overdue > 0 && <Alert tone="warning">{t("health.overdue", { count: data.outbox.overdue })}</Alert>}
          {!data ? (
            <Skeleton className="h-20 w-full" />
          ) : data.outbox.failed.length === 0 ? (
            <p className="text-sm text-muted">{t("health.none")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {data.outbox.failed.map((event) => (
                <li key={event.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {event.kind} · {t("health.attempts", { count: event.attempts })} · {formatDate(locale, event.createdAt, { day: "numeric", month: "short" })}
                    </p>
                    {event.lastError && <p className="truncate text-muted">{event.lastError}</p>}
                  </div>
                  {retried.includes(event.id) ? (
                    <span className="shrink-0 text-success">{t("health.retried")}</span>
                  ) : event.retryable ? (
                    <Button variant="secondary" className="shrink-0" onClick={() => void retry(event)}>
                      {t("health.retry")}
                    </Button>
                  ) : (
                    <span className="shrink-0 text-muted">{t("health.notRetryable")}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {error && <Alert>{error}</Alert>}
        </Card>
      </div>
    </section>
  );
}
