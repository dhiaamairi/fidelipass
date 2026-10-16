"use client";

import { useSyncExternalStore } from "react";
import { QrCode } from "@/components/loyalty-card";
import { Button, Card, PageSpinner } from "@/components/ui";
import type { Program } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useT } from "@/lib/i18n/client";
import { useDashboard } from "../dashboard-context";

const noSubscribe = () => () => {};

// Affiche à poser au comptoir : le client scanne, s'inscrit et reçoit sa carte. Impression A4.
export function PosterView() {
  const t = useT("dashboard");
  const common = useT("common");
  const { account, onAuthError } = useDashboard();
  const program = useApiData<Program>("/api/v1/dashboard/program", onAuthError);
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const url = `${origin}/${account.merchant.slug}`;

  if (!program.data || !origin) return <PageSpinner />;
  const p = program.data;
  const unitKey = p.type === "stamps" ? "card.units.stamps" : "card.units.points";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold">{t("poster.title")}</h1>
          <p className="text-muted">{t("poster.subtitle")}</p>
        </div>
        <Button onClick={() => window.print()}>{t("poster.print")}</Button>
      </div>
      <Card className="mx-auto flex w-full max-w-xl flex-col items-center gap-6 p-6 text-center sm:p-10 print:max-w-none print:border-0 print:shadow-none">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand">{t("poster.kicker")}</p>
        <h2 className="text-3xl font-bold break-words sm:text-4xl">{account.merchant.name}</h2>
        <p className="text-xl">{t.rich("poster.offer", { b: (text) => <strong>{text}</strong> }, { goal: p.goal, unit: common(unitKey, { count: p.goal }), reward: p.rewardLabel })}</p>
        <div className="w-full max-w-72">
          <QrCode value={url} label={t("poster.qrLabel", { merchant: account.merchant.name })} />
        </div>
        <p className="text-2xl font-semibold">{t("poster.scan")}</p>
        <p className="text-muted">
          {t("poster.noApp")}
          {p.welcomeStamps > 0 ? ` · ${t("poster.welcome", { count: p.welcomeStamps, unit: common(unitKey, { count: p.welcomeStamps }) })}` : ""}
        </p>
        <p className="font-mono text-sm break-all text-muted">{url.replace(/^https?:\/\//, "")}</p>
      </Card>
    </>
  );
}
