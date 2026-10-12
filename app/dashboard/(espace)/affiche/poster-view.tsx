"use client";

import { useSyncExternalStore } from "react";
import { QrCode } from "@/components/loyalty-card";
import { Button, Card, PageSpinner } from "@/components/ui";
import type { Program } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useDashboard } from "../dashboard-context";

const noSubscribe = () => () => {};

// Affiche à poser au comptoir : le client scanne, s'inscrit et reçoit sa carte. Impression A4.
export function PosterView() {
  const { account, onAuthError } = useDashboard();
  const program = useApiData<Program>("/api/v1/dashboard/program", onAuthError);
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const url = `${origin}/${account.merchant.slug}`;

  if (!program.data || !origin) return <PageSpinner />;
  const p = program.data;
  const unit = p.type === "stamps" ? "tampons" : "points";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold">Affiche QR</h1>
          <p className="text-muted">À imprimer et poser près de la caisse.</p>
        </div>
        <Button onClick={() => window.print()}>Imprimer</Button>
      </div>
      <Card className="mx-auto flex w-full max-w-xl flex-col items-center gap-6 p-6 text-center sm:p-10 print:max-w-none print:border-0 print:shadow-none">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand">Carte de fidélité</p>
        <h2 className="text-3xl font-bold break-words sm:text-4xl">{account.merchant.name}</h2>
        <p className="text-xl">
          {p.goal} {unit} = <strong>{p.rewardLabel}</strong>
        </p>
        <div className="w-full max-w-72">
          <QrCode value={url} label={`QR code d'inscription à la carte de fidélité de ${account.merchant.name}`} />
        </div>
        <p className="text-2xl font-semibold">Scannez, c&apos;est votre carte !</p>
        <p className="text-muted">
          Dans votre téléphone, sans application
          {p.welcomeStamps > 0 ? ` · ${p.welcomeStamps} ${p.welcomeStamps > 1 ? unit : unit.slice(0, -1)} offert${p.welcomeStamps > 1 ? "s" : ""} à l'inscription` : ""}
        </p>
        <p className="font-mono text-sm break-all text-muted">{url.replace(/^https?:\/\//, "")}</p>
      </Card>
    </>
  );
}
