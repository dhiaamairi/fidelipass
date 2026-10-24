"use client";

import dynamic from "next/dynamic";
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
  GiftIcon,
  IdBadgeIcon,
  MegaphoneIcon,
  PeopleIcon,
  QrCodeIcon,
  ShieldIcon,
  SparklesIcon,
  TabletIcon,
  TicketIcon,
} from "@/components/icons";
import { LanguageSwitcher } from "@/components/language-switcher";
import { Button, EmptyState, PageSpinner, PRESSABLE } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { formatDate, isReadOnly, subscriptionLabel, trialDaysLeft, type Account } from "@/lib/client/dashboard";
import { supabaseBrowser } from "@/lib/client/supabase";
import { useApiData } from "@/lib/client/use-api-data";
import { useT } from "@/lib/i18n/client";
import type { Locale } from "@/lib/i18n/config";
import { DashboardContext } from "./dashboard-context";

// Formulaire de création du commerce (aperçu de carte et modèles compris) : chargé seulement à la
// première connexion, pas avec chaque page du tableau de bord.
const CreateAccount = dynamic(() => import("./create-account").then((m) => m.CreateAccount), { loading: () => <PageSpinner /> });

// Libellés précis plutôt qu'« Accueil » : on sait ce qu'on trouvera avant de cliquer.
const NAV = [
  { href: "/dashboard", label: "nav.activity", Icon: ChartIcon },
  { href: "/dashboard/clients", label: "nav.customers", Icon: PeopleIcon },
  { href: "/dashboard/campagnes", label: "nav.campaigns", Icon: MegaphoneIcon },
  { href: "/dashboard/offres", label: "nav.offers", Icon: SparklesIcon },
  { href: "/dashboard/cartes-cadeaux", label: "nav.giftCards", Icon: GiftIcon },
  { href: "/dashboard/automatisations", label: "nav.automations", Icon: BoltIcon },
  { href: "/dashboard/historique", label: "nav.history", Icon: ClockIcon },
  { href: "/dashboard/alertes", label: "nav.alerts", Icon: ShieldIcon },
  { href: "/dashboard/programme", label: "nav.program", Icon: TicketIcon },
  { href: "/dashboard/equipe", label: "nav.team", Icon: IdBadgeIcon },
  { href: "/dashboard/appareils", label: "nav.devices", Icon: TabletIcon },
  { href: "/dashboard/abonnement", label: "nav.billing", Icon: CreditCardIcon },
  { href: "/dashboard/reglages", label: "nav.settings", Icon: GearIcon },
] as const;

// Langue choisie par le patron = langue de son commerce (emails, pages Stripe) : enregistrée avant
// le rechargement de la page dans la nouvelle langue.
async function saveMerchantLocale(locale: Locale): Promise<void> {
  await api("/api/v1/dashboard/account/locale", { method: "PUT", body: { locale } });
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const t = useT("dashboard");
  const common = useT("common");
  const router = useRouter();
  const account = useApiData<Account>("/api/v1/dashboard/account");
  const code = account.error?.code;

  useEffect(() => {
    if (code === "UNAUTHENTICATED") router.replace("/dashboard/connexion");
  }, [code, router]);

  if (account.loading && !account.data) return <PageSpinner />;
  if (code === "UNAUTHENTICATED") return <PageSpinner label={t("shell.redirecting")} />;
  if (code === "ACCOUNT_SETUP_REQUIRED") return <CreateAccount onCreated={account.reload} />;
  if (!account.data) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4">
        <EmptyState
          icon={<ExclamationTriangleIcon />}
          tone="danger"
          title={t("shell.unavailable")}
          action={
            <Button size="lg" className="rounded-full px-7" onClick={account.reload}>
              {common("error.retry")}
            </Button>
          }
        >
          {account.error ? errorText(account.error) : common("api.unexpected")}
        </EmptyState>
      </main>
    );
  }

  const data = account.data;
  const readOnly = isReadOnly(data.subscription, data.trial) || data.suspended === true;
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
        <Navigation merchantName={data.merchant.name} slug={data.merchant.slug} footer={subscriptionLabel(data.subscription, common, data.trial)} />
        <div className="flex min-w-0 flex-1 flex-col">
          {data.suspended && (
            <div className="bg-danger-soft px-4 py-3 text-sm text-danger print:hidden md:px-8">
              {t("shell.suspended")}{" "}
              <Link href="/aide#contact" className="font-semibold underline underline-offset-2">
                {t("shell.contact")}
              </Link>
            </div>
          )}
          {readOnly && !data.suspended && (
            <div className="bg-warning-soft px-4 py-3 text-sm text-warning print:hidden md:px-8">
              {data.trial?.expired
                ? t("shell.trialEnded")
                : data.subscription?.status === "paused"
                  ? t("shell.readOnlyPaused")
                  : t("shell.readOnlyCanceled")}{" "}
              <Link href="/dashboard/abonnement" className="font-semibold underline underline-offset-2">
                {data.trial?.expired ? t("shell.chooseOffer") : t("shell.reactivate")}
              </Link>
            </div>
          )}
          {data.trial && !data.trial.expired && (
            <div
              className={`px-4 py-3 text-sm print:hidden md:px-8 ${trialDaysLeft(data.trial) <= 3 ? "bg-warning-soft text-warning" : "bg-fill text-ink"}`}
            >
              {t("shell.trialLeft", { count: trialDaysLeft(data.trial), date: formatDate(data.trial.endsAt, t.locale) })}{" "}
              <Link href="/dashboard/abonnement" className="font-semibold underline underline-offset-2">
                {t("shell.chooseOffer")}
              </Link>
            </div>
          )}
          {data.subscription?.status === "past_due" && (
            <div className="bg-warning-soft px-4 py-3 text-sm text-warning print:hidden md:px-8">
              {t("shell.paymentFailed")}{" "}
              <Link href="/dashboard/abonnement" className="font-semibold underline underline-offset-2">
                {t("shell.updatePayment")}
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
  const t = useT("dashboard");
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
        {t(label)}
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
        <div className="flex items-center gap-1 md:hidden">
          <LanguageSwitcher variant="compact" onSelect={saveMerchantLocale} />
          <button type="button" onClick={signOut} aria-label={t("shell.signOut")} className={`flex size-10 items-center justify-center rounded-full text-muted hover:bg-fill hover:text-ink ${PRESSABLE}`}>
            <ExitIcon className="size-5" />
          </button>
        </div>
      </div>

      <nav aria-label={t("nav.label")} className="scroller-x flex gap-1 px-2 pb-2 md:flex-1 md:flex-col md:overflow-visible md:px-3 md:pe-3 md:[mask-image:none]">
        {links}
      </nav>

      <div className="hidden flex-col gap-0.5 px-3 pb-5 md:flex">
        <a href={`/${slug}`} target="_blank" rel="noreferrer" className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm text-muted hover:bg-fill hover:text-ink ${PRESSABLE}`}>
          <ArrowUpRightIcon className="size-5" />
          {t("shell.myPage")}
        </a>
        <Link href="/dashboard/affiche" className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm text-muted hover:bg-fill hover:text-ink ${PRESSABLE}`}>
          <QrCodeIcon className="size-5" />
          {t("shell.poster")}
        </Link>
        <a href="/aide" target="_blank" rel="noreferrer" className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm text-muted hover:bg-fill hover:text-ink ${PRESSABLE}`}>
          <ArrowUpRightIcon className="size-5" />
          {t("shell.help")}
        </a>
        <button type="button" onClick={signOut} className={`flex h-10 items-center gap-2.5 rounded-xl px-3 text-left text-sm text-muted hover:bg-fill hover:text-ink ${PRESSABLE}`}>
          <ExitIcon className="size-5" />
          {t("shell.signOut")}
        </button>
        <LanguageSwitcher variant="row" onSelect={saveMerchantLocale} />
        <p className="mt-3 px-3 text-xs text-muted">{footer}</p>
      </div>
    </aside>
  );
}
