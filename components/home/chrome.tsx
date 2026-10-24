// En-tête, pied de page et boutons de la page d'accueil (vitrine) : logo, liens vers les
// sections, et le bouton noir à pastille jaune qui mène à l'essai.
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRightIcon, TicketIcon } from "@/components/icons";
import { LanguageSwitcher } from "@/components/language-switcher";
import { PRESSABLE } from "@/components/ui";
import { TRIAL_DAYS } from "@/lib/billing/offer";
import type { Translator } from "@/lib/i18n/translator";
import { getT } from "@/lib/i18n/server";
import { MobileMenu } from "./mobile-menu";

const trial = { days: TRIAL_DAYS };

function sections(t: Translator<"home">) {
  return [
    { href: "#fonctionnement", label: t("nav.how") },
    { href: "#modeles", label: t("nav.templates") },
    { href: "#comptoir", label: t("nav.counter") },
    { href: "#tarifs", label: t("nav.pricing") },
    { href: "#questions", label: t("nav.questions") },
  ];
}

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <Link href="/" className={`flex items-center gap-2 text-lg font-bold tracking-tight ${inverted ? "text-white" : "text-ink"} ${PRESSABLE}`}>
      <span className={`flex size-8 items-center justify-center rounded-[9px] ${inverted ? "bg-white text-black" : "bg-ink text-surface"}`}>
        <TicketIcon className="size-[18px]" />
      </span>
      FidéliPass
    </Link>
  );
}

// Bouton principal : fond sombre et pastille jaune (claire sur fond noir avec `onDark`).
// Pour le masquer selon la largeur, l'envelopper : ses classes fixent déjà son affichage.
export function CtaLink({
  href,
  children,
  onDark = false,
  small = false,
  className = "",
}: {
  href: string;
  children: ReactNode;
  onDark?: boolean;
  small?: boolean;
  className?: string;
}) {
  const colors = onDark ? "bg-black text-white ring-1 ring-white/25 hover:bg-zinc-900" : "bg-ink text-surface hover:opacity-90";
  return (
    <Link
      href={href}
      className={`inline-flex ${small ? "h-10" : "h-11"} items-center gap-2.5 rounded-[10px] pr-4 pl-1.5 text-[15px] font-medium whitespace-nowrap ${colors} ${PRESSABLE} ${className}`}
    >
      <span className="flex size-8 items-center justify-center rounded-[7px] bg-highlight text-on-highlight">
        <TicketIcon className="size-[18px]" />
      </span>
      {children}
    </Link>
  );
}

export async function HomeHeader() {
  const t = await getT("home");
  const links = sections(t);
  return (
    <header className="sticky top-0 z-40 bg-paper/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
      <div aria-hidden className="scroll-progress pointer-events-none absolute inset-x-0 bottom-0 h-[3px] origin-left bg-highlight" />
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
        <Logo />
        <nav aria-label={t("nav.sections")} className="hidden items-center gap-7 text-[15px] whitespace-nowrap text-muted lg:flex">
          {links.map((section) => (
            <a key={section.href} href={section.href} className="transition-colors hover:text-ink">
              {section.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard"
            className={`hidden h-10 items-center rounded-[10px] px-4 text-[15px] font-medium whitespace-nowrap text-ink ring-1 ring-line hover:bg-fill sm:inline-flex ${PRESSABLE}`}
          >
            {t("nav.login")}
          </Link>
          <div className="hidden sm:block">
            <CtaLink href="/dashboard/inscription" small>
              {t("nav.try", trial)}
            </CtaLink>
          </div>
          <MobileMenu links={links} labels={{ menu: t("nav.menu"), sections: t("nav.sections"), merchantArea: t("nav.merchantArea") }} />
        </div>
      </div>
    </header>
  );
}

export async function HomeFooter() {
  const t = await getT("home");
  const legal = await getT("legal");
  const help = await getT("help");
  const footerLinks = [
    { title: t("footer.colPage"), links: sections(t) },
    {
      title: t("footer.colAccess"),
      links: [
        { href: "/dashboard", label: t("nav.merchantArea") },
        { href: "/counter", label: t("footer.openCounter") },
      ],
    },
    {
      title: t("footer.colInfo"),
      links: [
        { href: "/tarifs", label: t("pricingPage.meta") },
        { href: "/aide", label: help("meta") },
        { href: "/mentions-legales", label: legal("nav.notice") },
        { href: "/conditions", label: legal("nav.terms") },
        { href: "/confidentialite", label: t("footer.privacy") },
        { href: "/sous-traitance", label: legal("nav.dpa") },
      ],
    },
  ];
  return (
    <footer className="bg-black pb-[env(safe-area-inset-bottom)] text-white">
      <div className="mx-auto w-full max-w-6xl px-4 pt-16 sm:px-6 sm:pt-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-[radial-gradient(120%_120%_at_0%_0%,#2a2a2e,#0d0d0f_60%)] px-7 pt-10 ring-1 ring-white/10 sm:px-14 sm:pt-14">
          <div className="flex items-start justify-between gap-6">
            <p className="text-4xl leading-[1.05] font-medium tracking-[-0.04em] sm:text-6xl">
              {t("footer.tagline1")}
              <br />
              {t("footer.tagline2")}
            </p>
            <Link
              href="/dashboard/inscription"
              aria-label={t("footer.tryLabel", trial)}
              className={`flex h-12 w-16 shrink-0 items-center justify-center rounded-xl bg-white text-black hover:bg-zinc-200 ${PRESSABLE}`}
            >
              <ArrowRightIcon className="size-6" />
            </Link>
          </div>
          {/* Grand nom en fondu, ajusté pile à la largeur de la carte et coupé par son bas. */}
          <svg aria-hidden viewBox="0 0 1000 170" className="mt-8 -mb-[3%] block w-full select-none">
            <defs>
              <linearGradient id="home-wordmark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0.34" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <text x="0" y="168" textLength="1000" lengthAdjust="spacing" fill="url(#home-wordmark)" fontSize="200" fontWeight="700" letterSpacing="-10">
              FidéliPass
            </text>
          </svg>
        </div>

        <div className="grid gap-12 py-14 md:grid-cols-[1.1fr_2fr]">
          <div className="flex flex-col items-start gap-5">
            <Logo inverted />
            <p className="max-w-xs text-sm text-zinc-400">{t("footer.description")}</p>
            <CtaLink href="/dashboard/inscription" onDark>
              {t("nav.try", trial)}
            </CtaLink>
            <LanguageSwitcher variant="dark" />
          </div>
          <nav aria-label={t("footer.siteLinks")} className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {footerLinks.map((column) => (
              <div key={column.title} className="flex flex-col gap-3">
                <p className="text-xs font-semibold tracking-[0.14em] text-zinc-400 uppercase">{column.title}</p>
                {column.links.map((link) =>
                  link.href.startsWith("#") ? (
                    <a key={link.href} href={link.href} className="text-[15px] text-zinc-200 hover:text-white">
                      {link.label}
                    </a>
                  ) : (
                    <Link key={link.href} href={link.href} className="text-[15px] text-zinc-200 hover:text-white">
                      {link.label}
                    </Link>
                  ),
                )}
              </div>
            ))}
          </nav>
        </div>

        <div className="flex flex-col gap-2 border-t border-white/10 py-6 text-sm text-zinc-400 sm:flex-row sm:justify-between">
          <p>{t("footer.copyright")}</p>
          <p>{t("footer.madeFor")}</p>
        </div>
      </div>
    </footer>
  );
}
