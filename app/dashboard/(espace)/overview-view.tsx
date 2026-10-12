"use client";

import Link from "next/link";
import { useState } from "react";
import { Alert, Card, PageSpinner } from "@/components/ui";
import { errorText } from "@/lib/client/api";
import { lastVisitLabel, percent, type AtRiskCustomer, type Overview, type StaffActivity } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useDashboard } from "./dashboard-context";
import { useNow } from "./use-now";

const PERIODS = [
  { days: 7, label: "7 jours" },
  { days: 30, label: "30 jours" },
  { days: 90, label: "90 jours" },
] as const;

export function OverviewView() {
  const { account, onAuthError } = useDashboard();
  const now = useNow();
  const [days, setDays] = useState<(typeof PERIODS)[number]["days"]>(7);
  // Période arrondie à la minute : l'adresse reste stable d'un rendu à l'autre.
  const to = new Date(Math.floor(now / 60_000) * 60_000);
  const from = new Date(to.getTime() - days * 86_400_000);
  const overview = useApiData<Overview>(
    `/api/v1/dashboard/overview?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
    onAuthError,
  );
  const atRisk = useApiData<AtRiskCustomer[]>("/api/v1/dashboard/customers/at-risk?days=30", onAuthError);
  const activity = useApiData<StaffActivity>("/api/v1/dashboard/staff-activity?days=7", onAuthError);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Bonjour 👋</h1>
          <p className="text-muted">Voici comment se porte la fidélité chez {account.merchant.name}.</p>
        </div>
        <div className="flex rounded-xl border border-line bg-surface p-1" role="group" aria-label="Période">
          {PERIODS.map((p) => (
            <button
              key={p.days}
              type="button"
              onClick={() => setDays(p.days)}
              aria-pressed={days === p.days}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${days === p.days ? "bg-brand text-white" : "text-ink hover:bg-canvas"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {overview.error ? (
        <Alert>{errorText(overview.error)}</Alert>
      ) : !overview.data ? (
        <PageSpinner />
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Visites" value={overview.data.visits} hint={`sur ${days} jours`} />
          <Stat label="Nouveaux clients" value={overview.data.customers.new} hint={`${overview.data.customers.total} au total`} />
          <Stat label="Récompenses remises" value={overview.data.rewards} hint={`sur ${days} jours`} />
          <Stat label="Taux de retour" value={percent(overview.data.returnRate30d)} hint="clients revenus, 30 jours" />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold">Clients à relancer</h2>
            <Link href="/dashboard/clients?vue=relance" className="text-sm text-brand underline">
              Tout voir
            </Link>
          </div>
          <p className="text-sm text-muted">Pas revenus depuis plus de 30 jours.</p>
          {atRisk.error ? (
            <Alert>{errorText(atRisk.error)}</Alert>
          ) : !atRisk.data ? (
            <PageSpinner />
          ) : atRisk.data.length === 0 ? (
            <p className="text-sm">Personne pour l&apos;instant : vos clients reviennent. 🎉</p>
          ) : (
            <ul className="divide-y divide-line">
              {atRisk.data.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <Link href={`/dashboard/clients/${c.id}`} className="flex items-center justify-between gap-3 py-2 hover:text-brand">
                    <span className="font-medium">{c.firstName}</span>
                    <span className="text-sm text-muted">
                      {lastVisitLabel(c.lastVisitAt, now)} · {c.balance}/{c.goal}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Activité de l&apos;équipe</h2>
          <p className="text-sm text-muted">Tampons donnés sur 7 jours (hors tampons de bienvenue).</p>
          {activity.error ? (
            <Alert>{errorText(activity.error)}</Alert>
          ) : !activity.data ? (
            <PageSpinner />
          ) : activity.data.staff.length === 0 ? (
            <p className="text-sm">
              Aucun employé actif. <Link href="/dashboard/equipe" className="text-brand underline">Ajouter un employé</Link>
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {activity.data.staff.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="font-medium">{s.name}</span>
                  <span className={`text-sm ${s.alert ? "font-semibold text-danger" : "text-muted"}`}>
                    {s.earns} tampon{s.earns > 1 ? "s" : ""}
                    {s.voids > 0 ? ` · ${s.voids} annulation${s.voids > 1 ? "s" : ""}` : ""}
                    {s.alert ? " · inhabituel" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {activity.data?.staff.some((s) => s.alert) && (
            <Alert tone="warning">
              Activité inhabituelle : plus de 3 fois la moyenne des autres employés. Vérifiez les dernières opérations.
            </Alert>
          )}
        </Card>
      </div>
    </>
  );
}

function Stat({ label, value, hint }: { label: string; value: number | string; hint: string }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </Card>
  );
}
