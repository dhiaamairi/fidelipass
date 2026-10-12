import Link from "next/link";
import type { ReactNode } from "react";
import { BellIcon, ChartIcon, IdBadgeIcon, PersonPlusIcon, QrCodeIcon, ShieldIcon, TicketIcon } from "@/components/icons";
import { LoyaltyCard } from "@/components/loyalty-card";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { buttonClass } from "@/components/ui";
import { DEFAULT_DESIGN } from "@/lib/card-design/schema";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { PLANS } from "@/lib/client/dashboard";

// Carte d'exemple : le modèle « Café » de la bibliothèque, tel qu'un commerçant l'obtient en un clic.
const HOME_CARD = CARD_TEMPLATES.find((t) => t.id === "cafe")?.design ?? DEFAULT_DESIGN;

// Accueil public de FidéliPass. Le site vitrine complet viendra plus tard.
export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <section className="mx-auto grid w-full max-w-5xl items-center gap-12 px-4 py-14 sm:px-6 md:grid-cols-[1.15fr_0.85fr] md:py-24">
          <div className="flex flex-col gap-6">
            <p className="text-sm font-semibold tracking-wide text-brand uppercase">Barbiers, snacks, cafés</p>
            <h1 className="text-4xl font-bold sm:text-5xl">La carte de fidélité, dans le téléphone de vos clients.</h1>
            <p className="text-xl text-muted">
              Ajoutée à Apple Wallet ou Google Wallet en 30 secondes, sans application. Vous voyez qui revient, et vous relancez ceux qui ne
              reviennent plus.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/dashboard" className={`${buttonClass("primary", "lg")} rounded-full px-7`}>
                Essayer 30 jours
              </Link>
              <Link href="/counter" className={`${buttonClass("secondary", "lg")} rounded-full px-7`}>
                Ouvrir le comptoir
              </Link>
            </div>
          </div>
          <div className="mx-auto w-full max-w-sm md:-rotate-2" aria-hidden>
            <LoyaltyCard
              merchantName="Café du Centre"
              logoUrl={null}
              bannerUrl={null}
              design={HOME_CARD}
              state={{ type: "stamps", balance: 7, goal: 10 }}
              rewardLabel="Un café offert"
              firstName="Camille"
            />
          </div>
        </section>

        <Section title="Comment ça marche" subtitle="Trois gestes, et plus jamais de carte papier oubliée.">
          <ol className="grid gap-4 md:grid-cols-3">
            <Step n={1} icon={<QrCodeIcon />} title="Le client scanne">
              Le QR code posé près de la caisse. Prénom, téléphone : sa carte est prête, dans son Wallet ou sur une page web.
            </Step>
            <Step n={2} icon={<TicketIcon />} title="L'employé tamponne">
              Depuis la tablette ou le téléphone du commerce, avec son code PIN. Le tampon apparaît aussitôt sur la carte.
            </Step>
            <Step n={3} icon={<BellIcon />} title="Vous relancez">
              Les clients absents depuis 30 jours sont repérés pour vous, et chaque lundi un rapport arrive par email.
            </Step>
          </ol>
        </Section>

        <Section title="Pour le patron" subtitle="Tout se règle depuis le tableau de bord, sur ordinateur ou sur téléphone.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Feature icon={<ChartIcon />} title="Qui revient, qui ne revient plus">
              Visites, nouveaux clients, récompenses remises et taux de retour, sur 7, 30 ou 90 jours.
            </Feature>
            <Feature icon={<IdBadgeIcon />} title="Une équipe, des codes PIN">
              Chaque tampon est signé par l&apos;employé qui l&apos;a donné. Une activité inhabituelle vous est signalée.
            </Feature>
            <Feature icon={<PersonPlusIcon />} title="Votre programme, vos règles">
              Récompense, nombre de tampons, couleurs de la carte, tampon de bienvenue : modifiables à tout moment, sans casser les cartes en cours.
            </Feature>
            <Feature icon={<ShieldIcon />} title="Des données protégées">
              Hébergées en Europe, jamais partagées avec un autre commerce. Le client peut effacer ses données depuis sa carte.
            </Feature>
          </div>
        </Section>

        <Section title="Tarifs" subtitle="30 jours d'essai, puis paiement mensuel ou annuel, par carte ou prélèvement SEPA.">
          <div className="grid gap-4 sm:grid-cols-2">
            {PLANS.map((plan) => (
              <div key={plan.id} className="flex flex-col gap-3 rounded-3xl bg-surface p-6 shadow-[var(--elevation-card)]">
                <h3 className="text-lg font-semibold">{plan.name}</h3>
                <p className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-bold tabular-nums">{plan.month} €</span>
                  <span className="text-muted">HT / mois</span>
                </p>
                <p className="text-sm text-muted">
                  ou {plan.year} € HT par an, soit {Math.round(plan.year / 12)} € par mois
                </p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted">Un impayé ne coupe jamais le comptoir ni les cartes de vos clients.</p>
        </Section>

        <section className="mx-auto w-full max-w-5xl px-4 pt-6 pb-20 sm:px-6">
          <div className="flex flex-col items-center gap-5 rounded-3xl bg-brand-soft px-6 py-12 text-center">
            <h2 className="text-3xl font-bold">Prêt à ranger les cartes papier ?</h2>
            <p className="max-w-md text-muted">Créez votre compte avec votre email : pas de mot de passe, pas de carte bancaire pour l&apos;essai.</p>
            <Link href="/dashboard" className={`${buttonClass("primary", "lg")} rounded-full px-7`}>
              Commencer l&apos;essai gratuit
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
      <header className="mb-8 flex flex-col gap-2">
        <h2 className="text-3xl font-bold">{title}</h2>
        <p className="text-lg text-muted">{subtitle}</p>
      </header>
      {children}
    </section>
  );
}

function Step({ n, icon, title, children }: { n: number; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 rounded-3xl bg-surface p-6 shadow-[var(--elevation-card)]">
      <div className="flex items-center justify-between">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-brand [&>svg]:size-6">{icon}</span>
        <span className="text-sm font-semibold text-muted tabular-nums" aria-hidden>
          {n}
        </span>
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="text-muted">{children}</p>
    </li>
  );
}

function Feature({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 rounded-3xl bg-surface p-6 shadow-[var(--elevation-card)]">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand [&>svg]:size-6">{icon}</span>
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">{title}</h3>
        <p className="text-sm text-muted">{children}</p>
      </div>
    </div>
  );
}
