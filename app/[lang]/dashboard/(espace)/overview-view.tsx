"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRightIcon } from "@/components/icons";
import { SegmentedControl } from "@/components/segmented-control";
import { Alert, Card, Skeleton } from "@/components/ui";
import { errorText } from "@/lib/client/api";
import { lastVisitLabel, overviewPeriod, percent, type AtRiskCustomer, type Overview, type StaffActivity } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { formatNumber } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n/client";
import { useDashboard } from "./dashboard-context";
import { useNow } from "./use-now";

const PERIODS = [7, 30, 90] as const;

export function OverviewView() {
  const t = useT("dashboard");
  const common = useT("common");
  const { account, onAuthError } = useDashboard();
  const now = useNow();
  const [days, setDays] = useState<(typeof PERIODS)[number]>(7);
  const periods = PERIODS.map((value) => ({ value, label: t(`overview.periods.${value}`) }));
  const { from, to } = overviewPeriod(now, days);
  const overview = useApiData<Overview>(
    `/api/v1/dashboard/overview?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
    onAuthError,
  );
  const atRisk = useApiData<AtRiskCustomer[]>("/api/v1/dashboard/customers/at-risk?days=30", onAuthError);
  const activity = useApiData<StaffActivity>("/api/v1/dashboard/staff-activity?days=7", onAuthError);
  const stats = overview.data;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t("overview.title")}</h1>
          <p className="mt-1 text-muted">{t("overview.subtitle", { merchant: account.merchant.name })}</p>
        </div>
        <SegmentedControl label={t("overview.period")} options={periods} value={days} onChange={setDays} className="w-full sm:w-72" />
      </div>

      {overview.error ? (
        <Alert>{errorText(overview.error)}</Alert>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Stat label={t("overview.visits")} value={stats?.visits} hint={t("overview.overDays", { days })} />
          <Stat label={t("overview.newCustomers")} value={stats?.customers.new} hint={stats ? t("overview.total", { count: stats.customers.total }) : "…"} />
          <Stat label={t("overview.rewards")} value={stats?.rewards} hint={t("overview.overDays", { days })} />
          <Stat label={t("overview.returnRate")} value={stats ? percent(stats.returnRate30d, t.locale) : undefined} hint={t("overview.returnRateHint")} />
          <Stat
            label={t("overview.revenue")}
            value={stats ? (stats.revenue ? euros(stats.revenue.total, t.locale) : "—") : undefined}
            hint={
              !stats?.revenue
                ? stats
                  ? t("overview.revenuePro")
                  : "…"
                : stats.revenue.visitsWithAmount > 0
                  ? t("overview.revenueHint", { count: stats.revenue.visitsWithAmount, visits: stats.visits })
                  : t("overview.revenueEmpty")
            }
          />
          <Stat
            label={t("overview.averageBasket")}
            value={stats ? (stats.revenue?.averageBasket == null ? "—" : euros(stats.revenue.averageBasket, t.locale)) : undefined}
            hint={stats && !stats.revenue ? t("overview.revenuePro") : t("overview.overDays", { days })}
          />
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-semibold">{t("overview.atRisk")}</h2>
            <Link href="/dashboard/clients?vue=relance" className="text-sm font-medium text-brand">
              {t("overview.seeAll")}
            </Link>
          </div>
          <p className="text-sm text-muted">{t("overview.atRiskHint")}</p>
          {atRisk.error ? (
            <Alert>{errorText(atRisk.error)}</Alert>
          ) : !atRisk.data ? (
            <ListSkeleton />
          ) : atRisk.data.length === 0 ? (
            <p className="py-3 text-sm">{t("overview.nobodyAtRisk")}</p>
          ) : (
            <ul className="-mx-2 mt-2 divide-y divide-line">
              {atRisk.data.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <Link href={`/dashboard/clients/${c.id}`} className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-fill">
                    <span className="flex-1 font-medium">{c.firstName}</span>
                    <span className="text-sm text-muted tabular-nums">
                      {lastVisitLabel(c.lastVisitAt, now, common)} · {c.balance}/{c.goal}
                    </span>
                    <ChevronRightIcon className="size-4 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold">{t("overview.team")}</h2>
          <p className="text-sm text-muted">{t("overview.teamHint")}</p>
          {activity.error ? (
            <Alert>{errorText(activity.error)}</Alert>
          ) : !activity.data ? (
            <ListSkeleton />
          ) : activity.data.staff.length === 0 ? (
            <p className="py-3 text-sm">
              {t("overview.noStaff")}{" "}
              <Link href="/dashboard/equipe" className="font-medium text-brand">
                {t("overview.addStaff")}
              </Link>
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {activity.data.staff.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <span className="font-medium">{s.name}</span>
                  <span className={`text-sm tabular-nums ${s.alert ? "font-semibold text-danger" : "text-muted"}`}>
                    {t("overview.earns", { count: s.earns })}
                    {s.voids > 0 ? ` · ${t("overview.voids", { count: s.voids })}` : ""}
                    {s.alert ? ` · ${t("overview.unusual")}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {activity.data?.staff.some((s) => s.alert) && (
            <Alert tone="warning">{t("overview.unusualAlert")}</Alert>
          )}
        </Card>
      </div>
    </>
  );
}

const euros = (value: number, locale: Parameters<typeof formatNumber>[0]) => formatNumber(locale, value, { style: "currency", currency: "EUR" });

function Stat({ label, value, hint }: { label: string; value: number | string | undefined; hint: string }) {
  const t = useT("dashboard");
  return (
    <Card className="flex flex-col gap-1">
      <p className="text-sm font-medium text-muted">{label}</p>
      {value === undefined ? (
        <Skeleton className="my-1 h-9 w-20" />
      ) : (
        <p className={`font-bold tabular-nums ${typeof value === "string" && value.length > 7 ? "text-2xl sm:text-3xl" : "text-4xl"}`}>
          {typeof value === "number" ? formatNumber(t.locale, value) : value}
        </p>
      )}
      <p className="text-xs text-muted">{hint}</p>
    </Card>
  );
}

function ListSkeleton() {
  return (
    <div className="mt-2 flex flex-col gap-3 py-2" aria-hidden>
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-5 w-1/2" />
    </div>
  );
}
