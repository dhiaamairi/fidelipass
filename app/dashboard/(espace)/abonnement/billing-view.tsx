"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import { formatDate, PLANS, subscriptionLabel, type BillingInterval, type Plan } from "@/lib/client/dashboard";
import { useDashboard } from "../dashboard-context";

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
        <h1 className="text-2xl font-bold">Abonnement</h1>
        <p className="text-muted">Le comptoir et les cartes de vos clients fonctionnent toujours, même en cas d&apos;impayé.</p>
      </div>
      {checkoutDone && <Alert tone="success">Merci ! Votre abonnement est enregistré ; son statut s&apos;actualise dans quelques secondes.</Alert>}
      {error && <Alert>{error}</Alert>}

      <Card className="flex flex-col gap-2">
        <p className="text-sm text-muted">Offre actuelle</p>
        <p className="text-xl font-semibold">{subscriptionLabel(subscription)}</p>
        {subscription?.status === "trialing" && subscription.trialEnd && <p className="text-sm">Essai gratuit jusqu&apos;au {formatDate(subscription.trialEnd)}.</p>}
        {subscription && subscription.status !== "trialing" && subscription.currentPeriodEnd && (
          <p className="text-sm">
            {subscription.status === "canceled" ? "Fin de l'accès" : "Prochaine échéance"} : {formatDate(subscription.currentPeriodEnd)}
          </p>
        )}
        {!choosing && (
          <Button variant="secondary" className="self-start" onClick={() => go("portal")} loading={pending === "portal"}>
            Gérer mon abonnement (paiement, factures, offre)
          </Button>
        )}
      </Card>

      {choosing && (
        <>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{subscription ? "Se réabonner" : "Choisir une offre"}</h2>
            <div className="flex rounded-xl border border-line bg-surface p-1" role="group" aria-label="Facturation">
              {(
                [
                  ["month", "Mensuel"],
                  ["year", "Annuel"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setBillingInterval(id)}
                  aria-pressed={interval === id}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium ${interval === id ? "bg-brand text-white" : "text-ink hover:bg-canvas"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {PLANS.map((plan) => (
              <Card key={plan.id} className="flex flex-col gap-3">
                <p className="text-lg font-semibold">{plan.name}</p>
                <p>
                  <span className="text-3xl font-bold">{interval === "month" ? plan.month : plan.year} €</span>{" "}
                  <span className="text-muted">HT / {interval === "month" ? "mois" : "an"}</span>
                </p>
                {interval === "year" && <p className="text-sm text-success">Soit {Math.round((plan.year / 12) * 100) / 100} € HT par mois</p>}
                <Button onClick={() => go(plan.id)} loading={pending === plan.id} disabled={pending !== null}>
                  {subscription ? "Choisir" : "Essayer 30 jours gratuitement"}
                </Button>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted">
            {subscription
              ? "Paiement par carte ou prélèvement SEPA, sur la page sécurisée de Stripe."
              : "Sans carte bancaire pour l'essai. Paiement par carte ou prélèvement SEPA ensuite, sur la page sécurisée de Stripe. Sans moyen de paiement à la fin de l'essai, le tableau de bord passe en lecture seule (le comptoir continue)."}
          </p>
        </>
      )}
    </>
  );
}
