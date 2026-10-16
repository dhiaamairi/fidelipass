"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { CheckIcon } from "@/components/icons";
import { SegmentedControl } from "@/components/segmented-control";
import { Alert, Button, Card } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import { formatDate, planName, PLANS, subscriptionLabel, type BillingInterval, type Plan } from "@/lib/client/dashboard";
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

  // Sans abonnement ou résilié : choix d'une offre. Sinon : portail Stripe (carte, factures, offre).
  const choosing = !subscription || subscription.status === "canceled";
  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">{t("billing.title")}</h1>
        <p className="mt-1 text-muted">{t("billing.subtitle")}</p>
      </div>
      {checkoutDone && <Alert tone="success">{t("billing.thanks")}</Alert>}
      {error && <Alert>{error}</Alert>}

      <Card className="flex flex-col gap-2">
        <p className="text-sm font-medium text-muted">{t("billing.current")}</p>
        <p className="text-2xl font-semibold">{subscriptionLabel(subscription, common)}</p>
        {subscription?.status === "trialing" && subscription.trialEnd && <p className="text-sm">{t("billing.trialUntil", { date: formatDate(subscription.trialEnd, t.locale) })}</p>}
        {subscription && subscription.status !== "trialing" && subscription.currentPeriodEnd && (
          <p className="text-sm">
            {t(subscription.status === "canceled" ? "billing.accessEnds" : "billing.nextPayment", { date: formatDate(subscription.currentPeriodEnd, t.locale) })}
          </p>
        )}
        {!choosing && (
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
                <p className="text-lg font-semibold">{planName(plan.id, common)}</p>
                <div>
                  <p>
                    <span className="text-4xl font-bold tabular-nums">{t("billing.price", { price: interval === "month" ? plan.month : plan.year })}</span>{" "}
                    <span className="text-muted">{t(interval === "month" ? "billing.perMonth" : "billing.perYear")}</span>
                  </p>
                  {interval === "year" && (
                    <p className="mt-1 text-sm text-success tabular-nums">
                      {t("billing.monthlyEquivalent", { price: formatNumber(t.locale, Math.round((plan.year / 12) * 100) / 100) })}
                    </p>
                  )}
                </div>
                {!subscription && (
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <CheckIcon className="size-4 text-success" strokeWidth={2.5} />
                    {t("billing.trialNoCard")}
                  </p>
                )}
                <Button size="lg" onClick={() => go(plan.id)} loading={pending === plan.id} disabled={pending !== null} className="mt-auto">
                  {subscription ? t("billing.pick") : t("billing.tryFree")}
                </Button>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted">
            {subscription ? t("billing.paymentInfo") : t("billing.paymentInfoTrial")}
          </p>
        </>
      )}
    </>
  );
}
