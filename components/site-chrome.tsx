// En-tête et pied de page des pages FidéliPass (accueil, confidentialité, page introuvable).
// Les pages d'un commerce (inscription, carte) gardent l'identité du commerce et ne les ont pas.
import Link from "next/link";
import { buttonClass, PRESSABLE } from "./ui";

// Barre translucide : le contenu défile dessous (skill apple-design §12).
export function SiteHeader() {
  return (
    <header className="material-bar scroll-edge sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className={`text-lg font-bold tracking-tight text-ink ${PRESSABLE}`}>
          FidéliPass
        </Link>
        <Link href="/dashboard" className={`${buttonClass("secondary")} h-9 rounded-full px-4 text-sm`}>
          Espace commerçant
        </Link>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>FidéliPass · cartes de fidélité hébergées en Europe</p>
        <nav aria-label="Liens utiles" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/confidentialite" className="hover:text-ink">
            Confidentialité
          </Link>
          <Link href="/counter" className="hover:text-ink">
            Comptoir
          </Link>
          <Link href="/dashboard" className="hover:text-ink">
            Espace commerçant
          </Link>
        </nav>
      </div>
    </footer>
  );
}
