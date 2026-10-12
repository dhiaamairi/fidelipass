"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { CheckIcon } from "@/components/icons";
import { SegmentedControl } from "@/components/segmented-control";
import { Alert, Button, Card } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import { formatDate, PLANS, subscriptionLabel, type BillingInterval, type Plan } from "@/lib/client/dashboard";
import { useDashboard } from "../dashboard-context";

const INTERVALS = [
  { value: "month", label: "Mensuel" },
  { value: "year", label: "Annuel" },
] as const;

export function BillingView({ checkoutDone }: { checkoutDone: boolean }) {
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
        <h1 className="text-3xl font-bold">Abonnement</h1>
        <p className="mt-1 text-muted">Le comptoir et les cartes de vos clients fonctionnent toujours, même en cas d&apos;impayé.</p>
      </div>
      {checkoutDone && <Alert tone="success">Merci ! Votre abonnement est enregistré ; son statut s&apos;actualise dans quelques secondes.</Alert>}
      {error && <Alert>{error}</Alert>}

      <Card className="flex flex-col gap-2">
        <p className="text-sm font-medium text-muted">Offre actuelle</p>
        <p className="text-2xl font-semibold">{subscriptionLabel(subscription)}</p>
        {subscription?.status === "trialing" && subscription.trialEnd && <p className="text-sm">Essai gratuit jusqu&apos;au {formatDate(subscription.trialEnd)}.</p>}
        {subscription && subscription.status !== "trialing" && subscription.currentPeriodEnd && (
          <p className="text-sm">
            {subscription.status === "canceled" ? "Fin de l'accès" : "Prochaine échéance"} : {formatDate(subscription.currentPeriodEnd)}
          </p>
        )}
        {!choosing && (
          <Button variant="secondary" className="mt-2 self-start" onClick={() => go("portal")} loading={pending === "portal"}>
            Gérer mon abonnement (paiement, factures, offre)
          </Button>
        )}
      </Card>

      {choosing && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">{subscription ? "Se réabonner" : "Choisir une offre"}</h2>
            <SegmentedControl label="Facturation" options={INTERVALS} value={interval} onChange={setBillingInterval} className="w-full sm:w-56" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {PLANS.map((plan) => (
              <Card key={plan.id} className="flex flex-col gap-4">
                <p className="text-lg font-semibold">{plan.name}</p>
                <div>
                  <p>
                    <span className="text-4xl font-bold tabular-nums">{interval === "month" ? plan.month : plan.year} €</span>{" "}
                    <span className="text-muted">HT / {interval === "month" ? "mois" : "an"}</span>
                  </p>
                  {interval === "year" && (
                    <p className="mt-1 text-sm text-success tabular-nums">Soit {(Math.round((plan.year / 12) * 100) / 100).toLocaleString("fr-FR")} € HT par mois</p>
                  )}
                </div>
                {!subscription && (
                  <p className="flex items-center gap-2 text-sm text-muted">
                    <CheckIcon className="size-4 text-success" strokeWidth={2.5} />
                    30 jours d&apos;essai, sans carte bancaire
                  </p>
                )}
                <Button size="lg" onClick={() => go(plan.id)} loading={pending === plan.id} disabled={pending !== null} className="mt-auto">
                  {subscription ? "Choisir" : "Essayer gratuitement"}
                </Button>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted">
            {subscription
              ? "Paiement par carte ou prélèvement SEPA, sur la page sécurisée de Stripe."
              : "Paiement par carte ou prélèvement SEPA après l'essai, sur la page sécurisée de Stripe. Sans moyen de paiement à la fin de l'essai, le tableau de bord passe en lecture seule (le comptoir continue)."}
          </p>
        </>
      )}
    </>
  );
}
