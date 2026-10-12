"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Alert, Button, PageSpinner } from "@/components/ui";
import { ApiClientError, errorText } from "@/lib/client/api";
import { isReadOnly, subscriptionLabel, type Account } from "@/lib/client/dashboard";
import { supabaseBrowser } from "@/lib/client/supabase";
import { useApiData } from "@/lib/client/use-api-data";
import { CreateAccount } from "./create-account";
import { DashboardContext } from "./dashboard-context";

const NAV = [
  { href: "/dashboard", label: "Accueil" },
  { href: "/dashboard/clients", label: "Clients" },
  { href: "/dashboard/programme", label: "Programme" },
  { href: "/dashboard/equipe", label: "Équipe" },
  { href: "/dashboard/appareils", label: "Appareils" },
  { href: "/dashboard/abonnement", label: "Abonnement" },
] as const;

export function DashboardShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const account = useApiData<Account>("/api/v1/dashboard/account");
  const code = account.error?.code;

  useEffect(() => {
    if (code === "UNAUTHENTICATED") router.replace("/dashboard/connexion");
  }, [code, router]);

  if (account.loading && !account.data) return <PageSpinner />;
  if (code === "UNAUTHENTICATED") return <PageSpinner label="Redirection vers la connexion…" />;
  if (code === "ACCOUNT_SETUP_REQUIRED") return <CreateAccount onCreated={account.reload} />;
  if (!account.data) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 px-4">
        <Alert>{account.error ? errorText(account.error) : "Erreur inattendue, réessayez."}</Alert>
        <Button onClick={account.reload}>Réessayer</Button>
      </main>
    );
  }

  const data = account.data;
  const readOnly = isReadOnly(data.subscription);
  const onAuthError = (error: unknown) => {
    if (error instanceof ApiClientError && error.status === 401) {
      account.reload();
      return true;
    }
    return false;
  };

  return (
    <DashboardContext value={{ account: data, readOnly, reloadAccount: account.reload, onAuthError }}>
      <div className="flex flex-1 flex-col md:flex-row">
        <Sidebar merchantName={data.merchant.name} slug={data.merchant.slug} />
        <div className="flex min-w-0 flex-1 flex-col">
          {readOnly && (
            <div className="border-b border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning print:hidden">
              Abonnement {data.subscription?.status === "paused" ? "en pause" : "résilié"} : le tableau de bord est en lecture seule. Le comptoir et
              les cartes de vos clients continuent de fonctionner.{" "}
              <Link href="/dashboard/abonnement" className="font-semibold underline">
                Réactiver
              </Link>
            </div>
          )}
          {data.subscription?.status === "past_due" && (
            <div className="border-b border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning print:hidden">
              Le dernier paiement a échoué.{" "}
              <Link href="/dashboard/abonnement" className="font-semibold underline">
                Mettre à jour le moyen de paiement
              </Link>
            </div>
          )}
          <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 md:px-8">{children}</main>
          <p className="px-4 pb-6 text-center text-xs text-muted print:hidden md:px-8">{subscriptionLabel(data.subscription)}</p>
        </div>
      </div>
    </DashboardContext>
  );
}

function Sidebar({ merchantName, slug }: { merchantName: string; slug: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await supabaseBrowser()?.auth.signOut();
    router.replace("/dashboard/connexion");
  }

  return (
    <aside className="border-b border-line bg-surface print:hidden md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:flex-col md:border-r md:border-b-0">
      <div className="flex items-center justify-between gap-3 px-4 py-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand">FidéliPass</p>
          <p className="truncate font-semibold">{merchantName}</p>
        </div>
        <Button variant="ghost" className="md:hidden" onClick={signOut}>
          Déconnexion
        </Button>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-1 md:flex-col md:overflow-visible md:pb-0">
        {NAV.map((item) => {
          const active = item.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium ${active ? "bg-brand-soft text-brand" : "text-ink hover:bg-canvas"}`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="hidden flex-col gap-1 border-t border-line p-2 md:flex">
        <a href={`/${slug}`} target="_blank" rel="noreferrer" className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-canvas">
          Ma page d&apos;inscription ↗
        </a>
        <Link href="/dashboard/affiche" className="rounded-lg px-3 py-2 text-sm text-muted hover:bg-canvas">
          Affiche QR à imprimer
        </Link>
        <button type="button" onClick={signOut} className="rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-canvas">
          Déconnexion
        </button>
      </div>
    </aside>
  );
}
