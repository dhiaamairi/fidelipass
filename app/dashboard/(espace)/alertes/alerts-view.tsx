"use client";

import Link from "next/link";
import { CheckCircleIcon, ExclamationTriangleIcon, InfoCircleIcon } from "@/components/icons";
import { Alert, Card, Skeleton } from "@/components/ui";
import { errorText } from "@/lib/client/api";
import { alertText, formatDateTime, hasFeature, type AlertsResponse, type DashboardAlert } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useDashboard } from "../dashboard-context";
import { ProNotice } from "../pro-notice";

export function AlertsView() {
  const { account } = useDashboard();
  const pro = hasFeature(account, "alerts");
  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">Alertes</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Ce qui sort de l&apos;ordinaire ces 7 derniers jours : une carte créditée en boucle, un employé qui donne beaucoup plus de tampons que les autres,
          une tablette bloquée… Rien n&apos;est bloqué : vous êtes prévenu, vous décidez.
        </p>
      </div>
      {pro ? (
        <AlertList />
      ) : (
        <ProNotice title="Alertes de sécurité : offre Pro">
          Repérez les abus avant qu&apos;ils ne coûtent : tampons donnés en boucle, employé atypique, PIN forcé, gros montants.
        </ProNotice>
      )}
    </>
  );
}

function AlertList() {
  const { onAuthError } = useDashboard();
  const alerts = useApiData<AlertsResponse>("/api/v1/dashboard/alerts", onAuthError);
  if (alerts.error) return <Alert>{errorText(alerts.error)}</Alert>;
  if (!alerts.data) {
    return (
      <div className="flex flex-col gap-3" aria-hidden>
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
      </div>
    );
  }
  if (alerts.data.alerts.length === 0) {
    return (
      <Card className="flex items-center gap-3">
        <CheckCircleIcon className="size-6 shrink-0 text-success" />
        <p>Rien d&apos;inhabituel ces 7 derniers jours.</p>
      </Card>
    );
  }
  return (
    <Card className="p-0">
      <ul className="divide-y divide-line">
        {alerts.data.alerts.map((alert, i) => (
          <AlertRow key={`${alert.kind}-${i}`} alert={alert} />
        ))}
      </ul>
    </Card>
  );
}

function AlertRow({ alert }: { alert: DashboardAlert }) {
  const { title, advice } = alertText(alert);
  const high = alert.severity === "high";
  const link = alert.customer
    ? { href: `/dashboard/clients/${alert.customer.id}`, label: "Voir le client" }
    : alert.staff
      ? { href: "/dashboard/equipe", label: "Voir l'équipe" }
      : alert.device
        ? { href: "/dashboard/appareils", label: "Voir les appareils" }
        : null;
  return (
    <li className="flex items-start gap-3 px-5 py-4">
      <span className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full ${high ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning"}`}>
        {high ? <ExclamationTriangleIcon className="size-5" /> : <InfoCircleIcon className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-muted">{advice}</p>
        <p className="mt-1 text-xs text-muted">
          {formatDateTime(alert.at)}
          {link && (
            <>
              {" · "}
              <Link href={link.href} className="font-semibold text-brand underline-offset-2 hover:underline">
                {link.label}
              </Link>
            </>
          )}
        </p>
      </div>
    </li>
  );
}
