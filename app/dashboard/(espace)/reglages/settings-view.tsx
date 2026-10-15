"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Alert, Badge, Button, Card, Field, Input } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { INTEGRATION_INFO, INTEGRATIONS, type Account } from "@/lib/client/dashboard";
import { useDashboard } from "../dashboard-context";

const noSubscription = () => () => {};

export function SettingsView() {
  const { account, readOnly, reloadAccount, onAuthError } = useDashboard();
  const [name, setName] = useState(account.merchant.name);
  const [email, setEmail] = useState(account.merchant.ownerEmail);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [saved, setSaved] = useState(false);
  const dirty = name.trim() !== account.merchant.name || email.trim().toLowerCase() !== account.merchant.ownerEmail;
  // Adresse complète seulement dans le navigateur (pas d'écart entre le rendu serveur et client).
  const origin = useSyncExternalStore(noSubscription, () => window.location.origin, () => "");
  const signupUrl = `${origin}/${account.merchant.slug}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!dirty || readOnly) return;
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      await api("/api/v1/dashboard/account", { method: "PATCH", body: { name: name.trim(), ownerEmail: email.trim() } });
      setSaved(true);
      reloadAccount();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">Réglages</h1>
        <p className="mt-1 text-muted">Les informations de votre commerce et vos données.</p>
      </div>

      <Card className="flex max-w-2xl flex-col gap-5">
        <h2 className="text-xl font-semibold">Mon commerce</h2>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Field label="Nom du commerce" hint="Affiché en haut des cartes de vos clients. Un changement met à jour les cartes déjà installées." error={error?.fieldMessage("name")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} disabled={readOnly} />
          </Field>
          <Field label="Email du patron" hint="Reçoit le rapport du lundi et les messages sur l'abonnement. Votre connexion garde l'email de votre compte." error={error?.fieldMessage("ownerEmail")}>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" disabled={readOnly} />
          </Field>
          {error && !error.fieldMessage("name") && !error.fieldMessage("ownerEmail") && <Alert>{errorText(error)}</Alert>}
          {saved && <Alert tone="success">Enregistré. Les cartes installées se mettent à jour dans quelques minutes.</Alert>}
          <div>
            <Button type="submit" loading={loading} disabled={!dirty || readOnly || name.trim().length < 2}>
              Enregistrer
            </Button>
          </div>
        </form>
      </Card>

      <Card className="flex max-w-2xl flex-col gap-3">
        <h2 className="text-xl font-semibold">Ma page d&apos;inscription</h2>
        <p className="text-sm text-muted">L&apos;adresse imprimée sur votre affiche QR. Elle ne change pas quand vous renommez le commerce.</p>
        <p className="rounded-xl bg-fill px-3 py-2 font-mono text-sm break-all">{signupUrl}</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/affiche" className="inline-flex h-10 items-center rounded-full bg-fill px-4 text-sm font-semibold hover:bg-fill-strong">
            Affiche QR à imprimer
          </Link>
          <Link href="/dashboard/appareils" className="inline-flex h-10 items-center rounded-full bg-fill px-4 text-sm font-semibold hover:bg-fill-strong">
            Boutiques et adresses
          </Link>
        </div>
      </Card>

      <Card className="flex max-w-2xl flex-col gap-3">
        <h2 className="text-xl font-semibold">Données de vos clients</h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted">
          <li>
            <Link href="/dashboard/clients" className="text-brand hover:underline">
              Exporter vos clients
            </Link>{" "}
            (CSV) depuis la page Clients ; chaque export est noté dans le journal.
          </li>
          <li>Un client qui demande l&apos;effacement de ses données se supprime depuis sa fiche : il est anonymisé, vos statistiques restent justes.</li>
          <li>Les clients sans visite depuis 3 ans sont anonymisés automatiquement.</li>
        </ul>
        <Link href="/confidentialite" className="text-sm font-medium text-brand hover:underline">
          Politique de confidentialité
        </Link>
      </Card>

      <IntegrationsCard integrations={account.integrations} />
    </>
  );
}

// Services extérieurs de la plateforme : ce qui est branché sur ce serveur, ce que chacun permet.
function IntegrationsCard({ integrations }: { integrations: Account["integrations"] }) {
  const missing = INTEGRATIONS.filter((id) => !integrations[id]);
  return (
    <Card className="flex max-w-2xl flex-col gap-3">
      <div>
        <h2 className="text-xl font-semibold">Services de la plateforme</h2>
        <p className="text-sm text-muted">
          {missing.length === 0
            ? "Tous les services sont branchés : toutes les fonctions de votre offre marchent."
            : "Certaines fonctions ont besoin d'un service extérieur. Tant qu'il n'est pas branché, elles ne partent pas (le reste fonctionne)."}
        </p>
      </div>
      <ul className="divide-y divide-line">
        {INTEGRATIONS.map((id) => (
          <li key={id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-medium">{INTEGRATION_INFO[id].name}</p>
              <p className="text-sm text-muted">{INTEGRATION_INFO[id].enables}</p>
              {!integrations[id] && <p className="mt-0.5 text-xs text-muted">À brancher : {INTEGRATION_INFO[id].provider}</p>}
            </div>
            {integrations[id] ? <Badge tone="success">Branché</Badge> : <Badge tone="danger">À brancher</Badge>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
