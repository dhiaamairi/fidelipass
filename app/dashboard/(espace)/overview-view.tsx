"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRightIcon } from "@/components/icons";
import { SegmentedControl } from "@/components/segmented-control";
import { Alert, Card, Skeleton } from "@/components/ui";
import { errorText } from "@/lib/client/api";
import { lastVisitLabel, percent, type AtRiskCustomer, type Overview, type StaffActivity } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useDashboard } from "./dashboard-context";
import { useNow } from "./use-now";

const PERIODS = [
  { value: 7, label: "7 jours" },
  { value: 30, label: "30 jours" },
  { value: 90, label: "90 jours" },
] as const;

export function OverviewView() {
  const { account, onAuthError } = useDashboard();
  const now = useNow();
  const [days, setDays] = useState<(typeof PERIODS)[number]["value"]>(7);
  // Période arrondie à la minute : l'adresse reste stable d'un rendu à l'autre.
  const to = new Date(Math.floor(now / 60_000) * 60_000);
  const from = new Date(to.getTime() - days * 86_400_000);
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
          <h1 className="text-3xl font-bold">Activité</h1>
          <p className="mt-1 text-muted">Ce qui se passe chez {account.merchant.name}.</p>
        </div>
        <SegmentedControl label="Période" options={PERIODS} value={days} onChange={setDays} className="w-full sm:w-72" />
      </div>

      {overview.error ? (
        <Alert>{errorText(overview.error)}</Alert>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Visites" value={stats?.visits} hint={`sur ${days} jours`} />
          <Stat label="Nouveaux clients" value={stats?.customers.new} hint={stats ? `${stats.customers.total.toLocaleString("fr-FR")} au total` : "…"} />
          <Stat label="Récompenses remises" value={stats?.rewards} hint={`sur ${days} jours`} />
          <Stat label="Taux de retour" value={stats ? percent(stats.returnRate30d) : undefined} hint="clients revenus, 30 jours" />
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-semibold">Clients à relancer</h2>
            <Link href="/dashboard/clients?vue=relance" className="text-sm font-medium text-brand">
              Tout voir
            </Link>
          </div>
          <p className="text-sm text-muted">Pas revenus depuis plus de 30 jours.</p>
          {atRisk.error ? (
            <Alert>{errorText(atRisk.error)}</Alert>
          ) : !atRisk.data ? (
            <ListSkeleton />
          ) : atRisk.data.length === 0 ? (
            <p className="py-3 text-sm">Personne pour l&apos;instant : vos clients reviennent.</p>
          ) : (
            <ul className="-mx-2 mt-2 divide-y divide-line">
              {atRisk.data.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <Link href={`/dashboard/clients/${c.id}`} className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-fill">
                    <span className="flex-1 font-medium">{c.firstName}</span>
                    <span className="text-sm text-muted tabular-nums">
                      {lastVisitLabel(c.lastVisitAt, now)} · {c.balance}/{c.goal}
                    </span>
                    <ChevronRightIcon className="size-4 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold">Activité de l&apos;équipe</h2>
          <p className="text-sm text-muted">Tampons donnés sur 7 jours (hors tampons de bienvenue).</p>
          {activity.error ? (
            <Alert>{errorText(activity.error)}</Alert>
          ) : !activity.data ? (
            <ListSkeleton />
          ) : activity.data.staff.length === 0 ? (
            <p className="py-3 text-sm">
              Aucun employé actif.{" "}
              <Link href="/dashboard/equipe" className="font-medium text-brand">
                Ajouter un employé
              </Link>
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {activity.data.staff.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <span className="font-medium">{s.name}</span>
                  <span className={`text-sm tabular-nums ${s.alert ? "font-semibold text-danger" : "text-muted"}`}>
                    {s.earns} tampon{s.earns > 1 ? "s" : ""}
                    {s.voids > 0 ? ` · ${s.voids} annulation${s.voids > 1 ? "s" : ""}` : ""}
                    {s.alert ? " · inhabituel" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {activity.data?.staff.some((s) => s.alert) && (
            <Alert tone="warning">Activité inhabituelle : plus de 3 fois la moyenne des autres employés. Vérifiez les dernières opérations.</Alert>
          )}
        </Card>
      </div>
    </>
  );
}

function Stat({ label, value, hint }: { label: string; value: number | string | undefined; hint: string }) {
  return (
    <Card className="flex flex-col gap-1">
      <p className="text-sm font-medium text-muted">{label}</p>
      {value === undefined ? (
        <Skeleton className="my-1 h-9 w-20" />
      ) : (
        <p className="text-4xl font-bold tabular-nums">{typeof value === "number" ? value.toLocaleString("fr-FR") : value}</p>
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
