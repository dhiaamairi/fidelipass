// En-tête, pied de page et boutons de la page d'accueil (vitrine) : logo, liens vers les
// sections, et le bouton noir à pastille jaune qui mène à l'essai.
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRightIcon, TicketIcon } from "@/components/icons";
import { PRESSABLE } from "@/components/ui";
import { MobileMenu } from "./mobile-menu";

export const SECTIONS = [
  { href: "#fonctionnement", label: "Comment ça marche" },
  { href: "#modeles", label: "Modèles de carte" },
  { href: "#comptoir", label: "Comptoir" },
  { href: "#tarifs", label: "Tarifs" },
  { href: "#questions", label: "Questions" },
];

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

export function HomeHeader() {
  return (
    <header className="sticky top-0 z-40 bg-paper/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
      <div aria-hidden className="scroll-progress pointer-events-none absolute inset-x-0 bottom-0 h-[3px] origin-left bg-highlight" />
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Sections de la page" className="hidden items-center gap-7 text-[15px] whitespace-nowrap text-muted lg:flex">
          {SECTIONS.map((section) => (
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
            Se connecter
          </Link>
          <div className="hidden sm:block">
            <CtaLink href="/dashboard" small>
              Essayer 30 jours
            </CtaLink>
          </div>
          <MobileMenu links={SECTIONS} />
        </div>
      </div>
    </header>
  );
}

const FOOTER_LINKS = [
  { title: "La page", links: SECTIONS },
  {
    title: "Accès",
    links: [
      { href: "/dashboard", label: "Espace commerçant" },
      { href: "/counter", label: "Ouvrir le comptoir" },
    ],
  },
  { title: "Informations", links: [{ href: "/confidentialite", label: "Confidentialité" }] },
];

export function HomeFooter() {
  return (
    <footer className="bg-black pb-[env(safe-area-inset-bottom)] text-white">
      <div className="mx-auto w-full max-w-6xl px-4 pt-16 sm:px-6 sm:pt-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-[radial-gradient(120%_120%_at_0%_0%,#2a2a2e,#0d0d0f_60%)] px-7 pt-10 ring-1 ring-white/10 sm:px-14 sm:pt-14">
          <div className="flex items-start justify-between gap-6">
            <p className="text-4xl leading-[1.05] font-medium tracking-[-0.04em] sm:text-6xl">
              Chaque visite
              <br />
              compte.
            </p>
            <Link
              href="/dashboard"
              aria-label="Essayer FidéliPass pendant 30 jours"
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
            <p className="max-w-xs text-sm text-zinc-400">La carte de fidélité dans le téléphone de vos clients, sans application à installer.</p>
            <CtaLink href="/dashboard" onDark>
              Essayer 30 jours
            </CtaLink>
          </div>
          <nav aria-label="Liens du site" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {FOOTER_LINKS.map((column) => (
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
          <p>© FidéliPass · Cartes de fidélité hébergées en Europe</p>
          <p>Fait pour les commerces de quartier.</p>
        </div>
      </div>
    </footer>
  );
}
