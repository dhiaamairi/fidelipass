// En-tête et pied de page des pages FidéliPass (pages légales, page introuvable).
// Les pages d'un commerce (inscription, carte) gardent l'identité du commerce et ne les ont pas.
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { LanguageSwitcher } from "./language-switcher";
import { buttonClass, PRESSABLE } from "./ui";

// Barre translucide : le contenu défile dessous (skill apple-design §12).
export async function SiteHeader() {
  const t = await getT("common");
  return (
    <header className="material-bar scroll-edge sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className={`text-lg font-bold tracking-tight text-ink ${PRESSABLE}`}>
          FidéliPass
        </Link>
        <Link href="/dashboard" className={`${buttonClass("secondary")} h-9 rounded-full px-4 text-sm`}>
          {t("site.merchantArea")}
        </Link>
      </div>
    </header>
  );
}

export async function SiteFooter() {
  const t = await getT("common");
  const legal = await getT("legal");
  const help = await getT("help");
  const home = await getT("home");
  return (
    <footer className="mt-auto border-t border-line pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>{t("site.tagline")}</p>
        <nav aria-label={t("site.usefulLinks")} className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link href="/tarifs" className="hover:text-ink">
            {home("pricingPage.meta")}
          </Link>
          <Link href="/aide" className="hover:text-ink">
            {help("meta")}
          </Link>
          <Link href="/mentions-legales" className="hover:text-ink">
            {legal("nav.notice")}
          </Link>
          <Link href="/conditions" className="hover:text-ink">
            {legal("nav.terms")}
          </Link>
          <Link href="/confidentialite" className="hover:text-ink">
            {t("site.privacy")}
          </Link>
          <Link href="/counter" className="hover:text-ink">
            {t("site.counter")}
          </Link>
          <Link href="/dashboard" className="hover:text-ink">
            {t("site.merchantArea")}
          </Link>
          <LanguageSwitcher />
        </nav>
      </div>
    </footer>
  );
}
