import Link from "next/link";
import { LoyaltyCard } from "@/components/loyalty-card";
import { PRESSABLE } from "@/components/ui";

// Accueil public de FidéliPass. Le site vitrine complet viendra plus tard.
export default function Home() {
  return (
    <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 px-6 py-14 md:grid-cols-[1.15fr_0.85fr] md:py-24">
      <div className="flex flex-col gap-6">
        <p className="text-sm font-semibold tracking-wide text-brand uppercase">FidéliPass</p>
        <h1 className="text-4xl font-bold sm:text-5xl">La carte de fidélité, dans le téléphone de vos clients.</h1>
        <p className="text-xl text-muted">
          Ajoutée à Apple Wallet ou Google Wallet en 30 secondes, sans application. Vous voyez qui revient, et vous relancez ceux qui ne
          reviennent plus.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/dashboard"
            className={`inline-flex h-14 items-center justify-center rounded-full bg-brand px-7 text-lg font-semibold text-on-brand hover:bg-brand-strong ${PRESSABLE}`}
          >
            Espace commerçant
          </Link>
          <Link
            href="/counter"
            className={`inline-flex h-14 items-center justify-center rounded-full bg-fill px-7 text-lg font-semibold text-ink hover:bg-fill-strong ${PRESSABLE}`}
          >
            Ouvrir le comptoir
          </Link>
        </div>
      </div>
      <div className="mx-auto w-full max-w-sm md:-rotate-2" aria-hidden>
        <LoyaltyCard merchantName="Barbier du Centre" logoUrl={null} type="stamps" rewardLabel="Une coupe offerte" balance={7} goal={10} design={null} firstName="Camille" />
      </div>
    </main>
  );
}
