"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import {
  ArrowUpRightIcon,
  BoltIcon,
  ChartIcon,
  ClockIcon,
  CreditCardIcon,
  ExclamationTriangleIcon,
  ExitIcon,
  GearIcon,
  IdBadgeIcon,
  MegaphoneIcon,
  PeopleIcon,
  QrCodeIcon,
  ShieldIcon,
  TabletIcon,
  TicketIcon,
} from "@/components/icons";
import { Button, EmptyState, PageSpinner, PRESSABLE } from "@/components/ui";
import { ApiClientError, errorText } from "@/lib/client/api";
import { isReadOnly, subscriptionLabel, type Account } from "@/lib/client/dashboard";
import { supabaseBrowser } from "@/lib/client/supabase";
import { useApiData } from "@/lib/client/use-api-data";
import { CreateAccount } from "./create-account";
import { DashboardContext } from "./dashboard-context";

// Libellés précis plutôt qu'« Accueil » : on sait ce qu'on trouvera avant de cliquer.
const NAV = [
  { href: "/dashboard", label: "Activité", Icon: ChartIcon },
  { href: "/dashboard/clients", label: "Clients", Icon: PeopleIcon },
  { href: "/dashboard/campagnes", label: "Campagnes", Icon: MegaphoneIcon },
  { href: "/dashboard/automatisations", label: "Automatisations", Icon: BoltIcon },
  { href: "/dashboard/historique", label: "Historique", Icon: ClockIcon },
  { href: "/dashboard/alertes", label: "Alertes", Icon: ShieldIcon },
  { href: "/dashboard/programme", label: "Programme", Icon: TicketIcon },
  { href: "/dashboard/equipe", label: "Équipe", Icon: IdBadgeIcon },
  { href: "/dashboard/appareils", label: "Appareils", Icon: TabletIcon },
  { href: "/dashboard/abonnement", label: "Abonnement", Icon: CreditCardIcon },
  { href: "/dashboard/reglages", label: "Réglages", Icon: GearIcon },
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
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4">
        <EmptyState
          icon={<ExclamationTriangleIcon />}
          tone="danger"
          title="Tableau de bord indisponible"
          action={
            <Button size="lg" className="rounded-full px-7" onClick={account.reload}>
              Réessayer
            </Button>
          }
        >
          {account.error ? errorText(account.error) : "Erreur inattendue, réessayez."}
        </EmptyState>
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
        <Navigation merchantName={data.merchant.name} slug={data.merchant.slug} footer={subscriptionLabel(data.subscription)} />
        <div className="flex min-w-0 flex-1 flex-col">
          {readOnly && (
            <div className="bg-warning-soft px-4 py-3 text-sm text-warning print:hidden md:px-8">
              Abonnement {data.subscription?.status === "paused" ? "en pause" : "résilié"} : le tableau de bord est en lecture seule. Le comptoir et
              les cartes de vos clients continuent de fonctionner.{" "}
              <Link href="/dashboard/abonnement" className="font-semibold underline underline-offset-2">
                Réactiver
              </Link>
            </div>
          )}
          {data.subscription?.status === "past_due" && (
            <div className="bg-warning-soft px-4 py-3 text-sm text-warning print:hidden md:px-8">
              Le dernier paiement a échoué.{" "}
              <Link href="/dashboard/abonnement" className="font-semibold underline underline-offset-2">
                Mettre à jour le moyen de paiement
              </Link>
            </div>
          )}
          <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 md:px-8 md:py-10">{children}</main>
        </div>
      </div>
    </DashboardContext>
  );
}

// Ordinateur : barre latérale translucide (matière plus dense, elle structure la page).
// Téléphone : barre du haut translucide, le contenu défile dessous ; un filet n'apparaît qu'au défilement.
function Navigation({ merchantName, slug, footer }: { merchantName: string; slug: string; footer: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await supabaseBrowser()?.auth.signOut();
    router.replace("/dashboard/connexion");
  }

  const links = NAV.map(({ href, label, Icon }) => {
    const active = href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex h-11 shrink-0 items-center gap-2.5 rounded-xl px-3 text-[0.9375rem] font-medium md:h-10 ${PRESSABLE} ${
          active ? "bg-brand-soft text-brand" : "text-ink hover:bg-fill"
        }`}
      >
        <Icon className="size-5 shrink-0" />
        {label}
      </Link>
    );
  });

  return (
    <aside className="material-bar scroll-edge sticky top-0 z-30 print:hidden md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:overflow-y-auto md:shadow-[inset_-1px_0_0_var(--color-line)] md:after:hidden">
      <div className="flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 md:px-5 md:pt-6 md:pb-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-brand uppercase">FidéliPass</p>
          <p className="truncate text-lg font-semibold">{merchantName}</p>
        </div>
        <button type="button" onClick={signOut} aria-label="Déconnexion" className={`flex size-10 items-center justify-center rounded-full text-muted hover:bg-fill hover:text-ink md:hidden ${PRESSABLE}`}>
          <ExitIcon className="size-5" />
        </button>
      </div>

      <nav aria-label="Navigation du tableau de bord" className="scroller-x flex gap-1 px-2 pb-2 md:flex-1 md:flex-col md:overflow-visible md:px-3 md:pe-3 md:[mask-image:none]">
        {links}
      </nav>

      <div className="hidden flex-col gap-0.5 px-3 pb-5 md:flex">
        <a href={`/${slug}`} target="_blank" rel="noreferrer" className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm text-muted hover:bg-fill hover:text-ink ${PRESSABLE}`}>
          <ArrowUpRightIcon className="size-5" />
          Ma page d&apos;inscription
        </a>
        <Link href="/dashboard/affiche" className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm text-muted hover:bg-fill hover:text-ink ${PRESSABLE}`}>
          <QrCodeIcon className="size-5" />
          Affiche QR à imprimer
        </Link>
        <button type="button" onClick={signOut} className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-left text-sm text-muted hover:bg-fill hover:text-ink ${PRESSABLE}`}>
          <ExitIcon className="size-5" />
          Déconnexion
        </button>
        <p className="mt-3 px-3 text-xs text-muted">{footer}</p>
      </div>
    </aside>
  );
}
