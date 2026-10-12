import Link from "next/link";

// Accueil public de FidéliPass. Le site vitrine complet viendra plus tard.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-8 px-4 py-16">
      <div className="flex flex-col gap-4">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">FidéliPass</p>
        <h1 className="text-4xl font-bold leading-tight">La carte de fidélité dans le téléphone de vos clients.</h1>
        <p className="text-lg text-muted">
          Fini les cartes papier perdues : vos clients ajoutent leur carte à Apple Wallet ou Google Wallet en 30 secondes,
          sans application. Vous voyez qui revient, et vous relancez ceux qui ne reviennent plus.
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link href="/dashboard" className="flex h-14 items-center justify-center rounded-xl bg-brand px-6 text-lg font-semibold text-white hover:bg-brand-strong">
          Espace commerçant
        </Link>
        <Link href="/counter" className="flex h-14 items-center justify-center rounded-xl border border-line bg-surface px-6 text-lg font-semibold text-ink hover:bg-canvas">
          Ouvrir le comptoir
        </Link>
      </div>
    </main>
  );
}
