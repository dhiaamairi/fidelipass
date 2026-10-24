"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { CheckIcon, XMarkIcon } from "@/components/icons";
import { SegmentedControl } from "@/components/segmented-control";
import { Alert, Button, Card } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import {
  formatDate,
  PLAN_FEATURES,
  planFeatureLabel,
  planHighlights,
  planName,
  planPitch,
  PLANS,
  subscriptionLabel,
  yearlySaving,
  type BillingInterval,
  type Plan,
} from "@/lib/client/dashboard";
import { useT } from "@/lib/i18n/client";
import { formatNumber } from "@/lib/i18n/format";
import { useDashboard } from "../dashboard-context";

export function BillingView({ checkoutDone }: { checkoutDone: boolean }) {
  const t = useT("dashboard");
  const common = useT("common");
  const intervals = [
    { value: "month" as const, label: t("billing.monthly") },
    { value: "year" as const, label: t("billing.yearly") },
  ];
  const { account, reloadAccount, onAuthError } = useDashboard();
  const [interval, setBillingInterval] = useState<BillingInterval>("month");
  const [pending, setPending] = useState<Plan | "portal" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const subscription = account.subscription;

  // Retour de Stripe : le webhook peut arriver quelques secondes après, on relit l'abonnement.
  const refresh = useEffectEvent(() => reloadAccount());
  useEffect(() => {
    if (!checkoutDone) return;
    const timer = setTimeout(() => refresh(), 3000);
    return () => clearTimeout(timer);
  }, [checkoutDone]);

  async function go(target: Plan | "portal") {
    setPending(target);
    setError(null);
    try {
      const { url } =
        target === "portal"
          ? await api<{ url: string }>("/api/v1/dashboard/billing/portal", { method: "POST" })
          : await api<{ url: string }>("/api/v1/dashboard/billing/checkout", { method: "POST", body: { plan: target, interval } });
      window.location.assign(url); // page de paiement ou portail Stripe
    } catch (caught) {
      if (!onAuthError(caught)) setError(errorText(caught));
      setPending(null);
    }
  }

  // Sans abonnement, résilié ou en pause (essai Stripe fini sans moyen de paiement) : choix d'une
  // offre. Portail Stripe (carte, factures, offre) dès qu'un abonnement existe et n'est pas résilié.
  const choosing = !subscription || subscription.status === "canceled" || subscription.status === "paused";
  const portal = subscription !== null && subscription.status !== "canceled";
  const trial = account.trial;
  const inTrial = trial !== null && !trial.expired; // l'offre choisie maintenant démarre à la fin de l'essai
  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">{t("billing.title")}</h1>
        <p className="mt-1 text-muted">{t("billing.subtitle")}</p>
      </div>
      {!account.integrations.payments && <Alert tone="warning">{t("billing.paymentsMissing")}</Alert>}
      {checkoutDone && <Alert tone="success">{t("billing.thanks")}</Alert>}
      {error && <Alert>{error}</Alert>}

      <Card className="flex flex-col gap-2">
        <p className="text-sm font-medium text-muted">{t("billing.current")}</p>
        <p className="text-2xl font-semibold">{subscriptionLabel(subscription, common, trial)}</p>
        {trial && (
          <p className="text-sm">
            {trial.expired ? t("billing.trialOver") : t("billing.trialRunning", { date: formatDate(trial.endsAt, t.locale) })}
          </p>
        )}
        {subscription?.status === "trialing" && subscription.trialEnd && <p className="text-sm">{t("billing.trialUntil", { date: formatDate(subscription.trialEnd, t.locale) })}</p>}
        {subscription && subscription.status !== "trialing" && subscription.currentPeriodEnd && (
          <p className="text-sm">
            {t(subscription.status === "canceled" ? "billing.accessEnds" : "billing.nextPayment", { date: formatDate(subscription.currentPeriodEnd, t.locale) })}
          </p>
        )}
        {portal && (
          <Button variant="secondary" className="mt-2 self-start" onClick={() => go("portal")} loading={pending === "portal"}>
            {t("billing.manage")}
          </Button>
        )}
      </Card>

      {choosing && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">{subscription ? t("billing.resubscribe") : t("billing.choose")}</h2>
            <SegmentedControl label={t("billing.interval")} options={intervals} value={interval} onChange={setBillingInterval} className="w-full sm:w-56" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {PLANS.map((plan) => (
              <Card key={plan.id} className="flex flex-col gap-4">
                <div>
                  <p className="flex items-center gap-2 text-lg font-semibold">
                    {planName(plan.id, common)}
                    {plan.id === "pro" && <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand">{t("billing.recommended")}</span>}
                  </p>
                  <p className="text-sm text-muted">{planPitch(plan.id, common)}</p>
                </div>
                <div>
                  <p>
                    <span className="text-4xl font-bold tabular-nums">{t("billing.price", { price: interval === "month" ? plan.month : plan.year })}</span>{" "}
                    <span className="text-muted">{t(interval === "month" ? "billing.perMonth" : "billing.perYear")}</span>
                  </p>
                  {interval === "year" && (
                    <p className="mt-1 text-sm text-success tabular-nums">
                      {t("billing.monthlyEquivalent", { price: formatNumber(t.locale, Math.round((plan.year / 12) * 100) / 100) })}{" "}
                      <span className="font-semibold">{t("billing.yearlySaving", { amount: yearlySaving(plan) })}</span>
                    </p>
                  )}
                </div>
                {trial && !trial.expired && (
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <CheckIcon className="size-4 text-success" strokeWidth={2.5} />
                    {t("billing.trialKeeps", { date: formatDate(trial.endsAt, t.locale) })}
                  </p>
                )}
                <div className="flex flex-col gap-2 border-t border-line pt-4">
                  <p className="text-sm font-semibold">{planHighlights(plan.id, common).intro}</p>
                  <ul className="flex flex-col gap-1.5 text-sm">
                    {planHighlights(plan.id, common).items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" strokeWidth={2.5} />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <Button size="lg" onClick={() => go(plan.id)} loading={pending === plan.id} disabled={pending !== null} className="mt-auto">
                  {inTrial ? t("billing.tryFree") : t("billing.pick")}
                </Button>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted">
            {inTrial ? t("billing.paymentInfoTrial") : t("billing.paymentInfo")}
          </p>
        </>
      )}
      <PlanComparison current={account.plan} />
    </>
  );
}

// Ce que comprend chaque offre (dossier initial §4).
function PlanComparison({ current }: { current: Plan }) {
  const t = useT("dashboard");
  const common = useT("common");
  const cell = (value: boolean | number | "unlimited") =>
    typeof value !== "boolean" ? (
      <span className="font-semibold tabular-nums">{value === "unlimited" ? common("offers.unlimited") : value}</span>
    ) : value ? (
      <CheckIcon className="mx-auto size-5 text-success" strokeWidth={2.5} aria-label={t("billing.included")} />
    ) : (
      <XMarkIcon className="mx-auto size-4 text-muted" aria-label={t("billing.notIncluded")} />
    );
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{t("billing.compareTitle")}</h2>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="text-xs tracking-wide text-muted uppercase">
            <tr className="border-b border-line">
              <th className="px-5 py-3 font-semibold">{t("billing.feature")}</th>
              {PLANS.map((plan) => (
                <th key={plan.id} className={`w-28 px-3 py-3 text-center font-semibold ${plan.id === current ? "text-brand" : ""}`}>
                  {planName(plan.id, common)}
                  {plan.id === current && <span className="block text-[0.6875rem] normal-case">{t("billing.yourPlan")}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {PLAN_FEATURES.map((feature) => (
              <tr key={feature.id}>
                <td className="px-5 py-3">{planFeatureLabel(feature.id, common)}</td>
                <td className="px-3 py-3 text-center">{cell(feature.essential)}</td>
                <td className="px-3 py-3 text-center">{cell(feature.pro)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-muted">{t("billing.currentPlanNote", { plan: planName(current, common) })}</p>
    </section>
  );
}
