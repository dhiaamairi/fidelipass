import Link from "next/link";
import type { ReactNode } from "react";
import { CardCarousel } from "@/components/home/card-carousel";
import { CardMarquee } from "@/components/home/card-marquee";
import { CtaLink, HomeFooter, HomeHeader } from "@/components/home/chrome";
import {
  FAQ,
  HERO_CARDS,
  JOURNEY,
  MORE_CARDS,
  NOTICES,
  SHOWCASE,
  STATS,
  templateDesign,
  TRADES,
  WEEKLY_REPORT,
  type MiniCardData,
  type Stat,
} from "@/components/home/content";
import { CounterPhone, WalletPhone } from "@/components/home/phone";
import { RotatingWord } from "@/components/home/rotating-word";
import { StampJourney } from "@/components/home/stamp-journey";
import {
  ChartIcon,
  CheckIcon,
  ChevronDownIcon,
  IdBadgeIcon,
  PeopleIcon,
  QrCodeIcon,
  ShieldIcon,
  SparklesIcon,
  TabletIcon,
  TicketIcon,
  UndoIcon,
  BellIcon,
  BoltIcon,
  ClockIcon,
  SignpostIcon,
} from "@/components/icons";
import { LoyaltyCard, QrCode } from "@/components/loyalty-card";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { PLAN_HIGHLIGHTS, PLANS, yearlySaving } from "@/lib/client/dashboard";

// Accueil public de FidéliPass (vitrine) : fond chaud, grande carte noire, titres serrés en
// minuscules, blocs de chiffres, téléphones qui montrent les vraies cartes et le vrai comptoir.
export default function Home() {
  return (
    <div className="home flex min-h-full flex-1 flex-col bg-paper text-ink">
      <HomeHeader />
      <main className="flex flex-1 flex-col">
        <Hero />
        <Marquee />
        <Problem />
        <HowItWorks />
        <StampJourney
          {...JOURNEY}
          design={templateDesign(JOURNEY.card.template)}
          eyebrow="En direct"
          title="faites défiler : la carte se remplit"
        />
        <Templates />
        <Messages />
        <Counter />
        <Dashboard />
        <Pricing />
        <Questions />
        <FinalCall />
      </main>
      <HomeFooter />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Éléments communs
// ---------------------------------------------------------------------------------------------

const TITLE = "text-[clamp(2.25rem,5.6vw,3.75rem)] leading-[1.04] font-bold tracking-[-0.05em] text-ink";

function SectionTitle({ eyebrow, title, text, center = true }: { eyebrow?: string; title: ReactNode; text?: ReactNode; center?: boolean }) {
  return (
    <header className={`reveal flex flex-col gap-4 ${center ? "items-center text-center" : "items-start"}`}>
      {eyebrow && <p className="font-mono text-xs font-semibold tracking-[0.22em] text-muted uppercase">{eyebrow}</p>}
      <h2 className={TITLE}>{title}</h2>
      {text && <p className="max-w-2xl text-lg text-muted sm:text-xl">{text}</p>}
    </header>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-violet-500/12 px-3 py-1 text-sm font-medium text-violet-700 dark:text-violet-300">{children}</span>;
}

function ProBadge() {
  return <span className="rounded-full bg-violet-500/12 px-2 py-0.5 text-xs font-semibold text-violet-700 dark:text-violet-300">Offre Pro</span>;
}

// Pastille d'icône façon icône d'application, en dégradé.
function AppIcon({ children, tone }: { children: ReactNode; tone: "violet" | "amber" | "sky" }) {
  const tones = {
    violet: "from-violet-500 to-fuchsia-500",
    amber: "from-amber-400 to-orange-500",
    sky: "from-sky-400 to-indigo-500",
  };
  return (
    <span
      aria-hidden
      className={`flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_8px_20px_-8px_rgb(0_0_0/0.35)] [&>svg]:size-7 ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------
// Grande carte noire
// ---------------------------------------------------------------------------------------------

function Hero() {
  return (
    <section className="px-3 pt-2 sm:px-6">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-black text-white ring-1 ring-white/10">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_65%_at_80%_108%,rgb(255_196_70/0.36),transparent_70%),radial-gradient(45%_55%_at_8%_112%,rgb(255_160_40/0.16),transparent_70%)]"
        />
        <div aria-hidden className="starfield pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(75%_70%_at_45%_25%,#000,transparent)]" />

        <div className="relative grid gap-8 px-6 pt-12 sm:px-12 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-4 lg:px-14 lg:pt-0">
          <div className="flex flex-col items-start gap-6 lg:py-20">
            <h1 className="text-[2.6rem] leading-[1.02] font-bold tracking-[-0.045em] sm:text-6xl lg:text-[4rem]">
              La carte de fidélité la plus simple pour les{" "}
              <RotatingWord words={TRADES} label="commerces de quartier" className="text-highlight" />
            </h1>
            <p className="max-w-xl text-lg text-zinc-300 sm:text-xl">
              Ajoutée à Apple Wallet ou Google Wallet en 30 secondes, sans application. Vous voyez qui revient, et vous relancez ceux qui ne
              reviennent plus.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/dashboard"
                className="inline-flex h-11 items-center rounded-[10px] bg-white px-5 text-[15px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-200 active:scale-[0.97]"
              >
                Essayer 30 jours
              </Link>
              <CtaLink href="/counter" onDark>
                Ouvrir le comptoir
              </CtaLink>
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-400">
              {["30 jours d'essai", "Sans carte bancaire", "Hébergé en Europe"].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <CheckIcon className="size-4 text-highlight" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Deux téléphones coupés par le bas de la carte, comme posés derrière elle. */}
          <div className="relative h-[330px] sm:h-[430px] lg:h-auto">
            <WalletPhone
              card={HERO_CARDS.back}
              design={templateDesign(HERO_CARDS.back.template)}
              className="parallax-back absolute top-14 left-1/2 z-0 translate-x-[2%] [--phone-zoom:0.53] sm:[--phone-zoom:0.62] lg:top-32 lg:right-2 lg:left-auto lg:translate-x-0"
            />
            <WalletPhone
              card={HERO_CARDS.front}
              design={templateDesign(HERO_CARDS.front.template)}
              className="parallax-front absolute top-0 left-1/2 z-10 -translate-x-[82%] [--phone-zoom:0.58] sm:[--phone-zoom:0.69] lg:top-16 lg:left-2 lg:translate-x-0"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Bandeau de cartes qui défile
// ---------------------------------------------------------------------------------------------

function Marquee() {
  const withDesign = (cards: MiniCardData[]) => cards.map((card) => ({ ...card, design: templateDesign(card.template) }));
  return (
    <section className="pt-14 sm:pt-20">
      <p className="reveal px-4 text-center text-sm font-medium text-muted">
        Barbiers, cafés, boulangeries, ongleries, garages… {CARD_TEMPLATES.length} modèles de carte, à vos couleurs.
      </p>
      <div className="mt-6">
        <CardMarquee rows={[withDesign(SHOWCASE), withDesign(MORE_CARDS)]} />
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Le problème : faire revenir
// ---------------------------------------------------------------------------------------------

function Problem() {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 pt-20 sm:px-6 sm:pt-28">
      <SectionTitle
        title={
          <>
            notre mission <span aria-hidden>→</span> faire revenir vos clients
          </>
        }
        text="Les cartes en carton se perdent, et une première visite s'oublie vite. FidéliPass transforme ce premier passage en habitude."
      />
      <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {STATS.map((stat) => (
          <StatCard key={stat.value} stat={stat} />
        ))}
      </div>
    </section>
  );
}

function StatCard({ stat }: { stat: Stat }) {
  const dark = stat.tone === "dark";
  return (
    <div
      className={`reveal relative flex min-h-64 flex-col justify-between gap-8 overflow-hidden rounded-[1.75rem] p-8 ${
        dark ? "bg-black text-white ring-1 ring-white/10 [--grid-line:rgb(255_255_255/0.07)]" : "bg-surface text-ink shadow-[var(--elevation-card)]"
      }`}
    >
      {stat.tone === "warm" ? (
        <div aria-hidden className="absolute inset-y-0 right-0 w-3/4 bg-[radial-gradient(65%_70%_at_100%_35%,rgb(255_176_102/0.5),transparent_72%)]" />
      ) : (
        <div aria-hidden className="grid-lines absolute inset-0" />
      )}
      <div className="relative">
        <p className="text-[3.4rem] leading-none font-bold tracking-[-0.05em] tabular-nums">{stat.value}</p>
        <h3 className={`mt-4 text-base font-medium ${dark ? "text-zinc-100" : "text-ink"}`}>{stat.title}</h3>
      </div>
      <p className={`relative ${dark ? "text-zinc-400" : "text-muted"}`}>{stat.text}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Comment ça marche
// ---------------------------------------------------------------------------------------------

function HowItWorks() {
  return (
    <section id="fonctionnement" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 pt-24 sm:px-6 sm:pt-32">
      <SectionTitle eyebrow="Comment ça marche" title="trois gestes, et plus de carte papier" text="Rien à installer pour vos clients, aucun matériel spécial pour vous." />
      <ol className="mt-12 grid gap-4 lg:grid-cols-3">
        <Step n={1} icon={<QrCodeIcon />} tone="violet" title="Le client scanne" visual={<PosterVisual />}>
          Le QR code posé près de la caisse. Prénom, téléphone : sa carte est prête, dans son Wallet ou sur une page web.
        </Step>
        <Step n={2} icon={<TicketIcon />} tone="amber" title="L'employé tamponne" visual={<StampsVisual />}>
          Depuis la tablette ou le téléphone du commerce, avec son code PIN. Le tampon apparaît aussitôt sur la carte.
        </Step>
        <Step n={3} icon={<BellIcon />} tone="sky" title="Vous relancez" visual={<WinbackVisual />}>
          Les clients absents depuis 30 jours sont repérés pour vous, et chaque lundi un rapport arrive par email.
        </Step>
      </ol>
    </section>
  );
}

function Step({ n, icon, tone, title, visual, children }: { n: number; icon: ReactNode; tone: "violet" | "amber" | "sky"; title: string; visual: ReactNode; children: ReactNode }) {
  return (
    <li className="reveal flex flex-col gap-5 overflow-hidden rounded-[2rem] bg-surface p-7 shadow-[var(--elevation-card)] sm:p-8">
      <div className="flex items-center justify-between">
        <AppIcon tone={tone}>{icon}</AppIcon>
        <span className="rounded-full bg-fill px-3 py-1 text-sm font-semibold text-muted tabular-nums">Étape {n}</span>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h3>
        <p className="text-muted">{children}</p>
      </div>
      <div aria-hidden className="mt-auto rounded-2xl bg-paper p-4">
        {visual}
      </div>
    </li>
  );
}

function PosterVisual() {
  return (
    <div className="mx-auto flex w-40 flex-col items-center gap-2 rounded-xl bg-white p-3 text-center text-zinc-900 shadow-[var(--elevation-card)]">
      <p className="text-[9px] font-semibold tracking-[0.16em] text-zinc-500 uppercase">Carte de fidélité</p>
      <p className="text-sm leading-tight font-bold">Café du Centre</p>
      <div className="w-24">
        <QrCode value="FidéliPass : affiche d'exemple" label="QR code d'exemple" />
      </div>
      <p className="text-[10px] font-semibold">Scannez, c&apos;est votre carte !</p>
    </div>
  );
}

function StampsVisual() {
  return (
    <div className="flex flex-col items-center gap-3 py-2">
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={`flex size-8 items-center justify-center rounded-full ${i < 4 ? "bg-ink text-surface" : "ring-1 ring-line"} ${i === 3 ? "animate-stamp-in" : ""}`}
          >
            {i < 4 && <CheckIcon className="size-4" />}
          </span>
        ))}
      </div>
      <span className="rounded-full bg-highlight px-3 py-1 text-xs font-semibold text-on-highlight">Tampon ajouté · 4 / 10</span>
    </div>
  );
}

function WinbackVisual() {
  const rows = [
    { name: "Sofia", days: 32 },
    { name: "Adam", days: 41 },
    { name: "Nora", days: 35 },
  ];
  return (
    <ul className="flex flex-col divide-y divide-line rounded-xl bg-surface px-3 shadow-[var(--elevation-card)]">
      {rows.map((row) => (
        <li key={row.name} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span>
            <span className="font-semibold">{row.name}</span>
            <span className="text-muted"> · {row.days} jours sans visite</span>
          </span>
          <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">Relance envoyée</span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------------------------
// Modèles de carte
// ---------------------------------------------------------------------------------------------

function Templates() {
  return (
    <section id="modeles" className="mt-24 scroll-mt-20 bg-paper-deep py-20 sm:mt-32 sm:py-28">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <SectionTitle
          eyebrow="Modèles de carte"
          title="une carte pour chaque commerce"
          text={`${CARD_TEMPLATES.length} modèles prêts à l'emploi, tous personnalisables : logo, couleurs, forme des tampons, photo et textes.`}
        />
      </div>
      <div className="mt-12">
        <CardCarousel label="Exemples de cartes de fidélité">
          {SHOWCASE.map((card) => (
            <figure key={card.template}>
              <WalletPhone card={card} design={templateDesign(card.template)} cut className="[--phone-zoom:0.636] sm:[--phone-zoom:0.697]" />
              <figcaption className="mt-5 px-1">
                <h3 className="text-xl font-semibold tracking-[-0.01em]">{card.title}</h3>
                <p className="mt-1.5 text-muted">{card.text}</p>
              </figcaption>
            </figure>
          ))}
        </CardCarousel>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Messages automatiques
// ---------------------------------------------------------------------------------------------

function Messages() {
  return (
    <section id="messages" className="scroll-mt-20 px-3 pt-24 sm:px-6 sm:pt-32">
      <div className="mx-auto max-w-6xl rounded-[2rem] bg-surface p-6 shadow-[var(--elevation-card)] sm:p-12">
        <header className="reveal flex flex-col items-center gap-5 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 px-3.5 py-1.5 text-sm font-semibold text-white">
            <SparklesIcon className="size-4" />
            Messages automatiques
          </span>
          <h2 className={TITLE}>
            des messages qui font{" "}
            <span className="bg-gradient-to-r from-fuchsia-600 via-violet-600 to-teal-500 bg-clip-text text-transparent dark:from-fuchsia-400 dark:via-violet-400 dark:to-teal-300">
              revenir
            </span>{" "}
            vos clients
          </h2>
          <p className="max-w-2xl text-lg text-muted sm:text-xl">
            Ils arrivent sur la carte du client, au bon moment, sans que vous ayez rien à faire : bienvenue, « presque là », récompense, anniversaire,
            relance des absents, et vos campagnes.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Pill>automatiques</Pill>
            <Pill>sur la carte</Pill>
            <Pill>vos propres textes</Pill>
          </div>
        </header>

        <div className="mt-12 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {NOTICES.map((notice) => (
            <div key={notice.title} className="reveal flex flex-col gap-4">
              <Notification header={notice.header} body={notice.body} />
              <div className="px-1">
                <h3 className="flex flex-wrap items-center gap-2 text-xl font-semibold tracking-[-0.01em]">
                  {notice.title}
                  {notice.pro && <ProBadge />}
                </h3>
                <p className="mt-1 text-muted">{notice.text}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="reveal mt-12 grid items-center gap-6 rounded-[1.75rem] bg-paper p-6 ring-1 ring-line/60 sm:p-8 lg:grid-cols-[1fr_1.1fr]">
          <div className="flex flex-col items-start gap-3">
            <h3 className="text-2xl font-bold tracking-[-0.03em]">Chaque message se règle</h3>
            <p className="text-muted">
              Marche ou arrêt, titre, texte : vous écrivez comme vous parlez à vos clients. Le prénom, le solde et la récompense se remplissent tout seuls,
              pour chaque client.
            </p>
          </div>
          <div aria-hidden className="flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-[var(--elevation-card)]">
            <p className="rounded-xl bg-fill px-3 py-2 font-mono text-sm">
              {"{prenom}"}, plus que {"{reste}"} avant : {"{recompense}"} !
            </p>
            <p className="flex items-center gap-2 text-sm text-muted">
              <ChevronDownIcon className="size-4" />
              devient, sur la carte de Léa
            </p>
            <p className="rounded-xl bg-violet-500/10 px-3 py-2 text-sm font-semibold">Léa, plus que 1 tampon avant : Un café offert !</p>
          </div>
        </div>

        <div className="reveal mt-12 grid items-center gap-8 rounded-[1.75rem] bg-pastel p-6 sm:p-10 lg:grid-cols-2">
          <div className="flex flex-col items-start gap-4">
            <AppIcon tone="violet">
              <ChartIcon />
            </AppIcon>
            <h3 className="text-3xl font-bold tracking-[-0.03em]">Chaque lundi, votre rapport</h3>
            <p className="text-lg text-muted">
              Un email résume votre semaine : visites, nouveaux clients, récompenses offertes, et les clients relancés qui sont revenus.
            </p>
          </div>
          <div aria-hidden className="rounded-2xl bg-surface p-5 shadow-[var(--elevation-raised)]">
            <p className="text-xs text-muted">De : FidéliPass · lundi 8 h</p>
            <p className="mt-1 font-semibold">{WEEKLY_REPORT.subject}</p>
            <dl className="mt-3 divide-y divide-line">
              {WEEKLY_REPORT.lines.map((line) => (
                <div key={line.label} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
                  <dt>
                    {line.label}
                    {line.hint && <span className="text-muted"> · {line.hint}</span>}
                  </dt>
                  <dd className="text-base font-semibold tabular-nums">{line.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}

// Notification telle qu'elle s'affiche sur l'écran de verrouillage.
function Notification({ header, body }: { header: string; body: string }) {
  return (
    <div aria-hidden className="rounded-[1.25rem] bg-paper p-4 shadow-[var(--elevation-card)] ring-1 ring-line/60">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className="flex size-5 items-center justify-center rounded-md bg-[#3E2723] text-[10px] font-bold text-white">C</span>
        <span className="font-medium tracking-wide uppercase">Café du Centre</span>
        <span className="ml-auto">maintenant</span>
      </div>
      <p className="mt-2 font-semibold">{header}</p>
      <p className="text-[15px]">{body}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Comptoir
// ---------------------------------------------------------------------------------------------

function Counter() {
  const chips = [
    { icon: <TabletIcon />, label: "Tablette ou téléphone" },
    { icon: <IdBadgeIcon />, label: "Un code PIN par employé" },
    { icon: <UndoIcon />, label: "Annulation en un geste" },
    { icon: <ShieldIcon />, label: "Pas de tampon en double" },
    { icon: <ClockIcon />, label: "Marche même sans internet" },
  ];
  return (
    <section id="comptoir" className="mt-24 scroll-mt-20 bg-paper-deep py-20 sm:mt-32 sm:py-28">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="reveal mx-auto">
          <CounterPhone className="[--phone-zoom:0.64] sm:[--phone-zoom:0.69]" />
        </div>
        <div className="flex flex-col items-start gap-6">
          <SectionTitle
            center={false}
            eyebrow="Comptoir"
            title="tamponnez sans matériel en plus"
            text="La tablette ou le téléphone du commerce suffit. On scanne le QR code de la carte, l'employé tape son code PIN, et le tampon apparaît aussitôt chez le client. Une douchette USB fonctionne aussi."
          />
          <ul className="reveal flex flex-wrap gap-2.5">
            {chips.map((chip) => (
              <li key={chip.label} className="flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-[15px] ring-1 ring-line [&>svg]:size-[18px] [&>svg]:text-muted">
                {chip.icon}
                {chip.label}
              </li>
            ))}
          </ul>
          <div className="reveal flex w-full items-start gap-4 rounded-[1.5rem] bg-surface p-5 ring-1 ring-line">
            <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-ink text-surface [&>svg]:size-6">
              <QrCodeIcon />
            </span>
            <div className="flex flex-col gap-1">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                Ou bien c&apos;est le client qui scanne
                <ProBadge />
              </p>
              <p className="text-[15px] text-muted">
                La tablette affiche un QR code qui change toutes les 30 secondes. Le client le scanne avec sa carte, la demande apparaît au comptoir et
                l&apos;employé la valide d&apos;un geste.
              </p>
            </div>
          </div>
          <p className="reveal text-[15px] text-muted">
            Coupure de réseau ? Les tampons sont gardés sur la tablette et partent tout seuls au retour d&apos;internet, sans jamais compter deux fois.
          </p>
          <CtaLink href="/counter" className="reveal">
            Ouvrir le comptoir
          </CtaLink>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Tableau de bord du patron
// ---------------------------------------------------------------------------------------------

function Dashboard() {
  const tiles = [
    { label: "Visites", value: "128", hint: "sur 30 jours" },
    { label: "Nouveaux clients", value: "23", hint: "sur 30 jours" },
    { label: "Récompenses", value: "11", hint: "remises" },
    { label: "Taux de retour", value: "64 %", hint: "clients revenus" },
  ];
  const features: { icon: ReactNode; title: string; text: string; pro?: boolean }[] = [
    {
      icon: <TicketIcon />,
      title: "Votre programme, vos règles",
      text: "Tampons ou points, récompense, tampon de bienvenue : modifiables à tout moment, sans casser les cartes en cours.",
    },
    {
      icon: <BoltIcon />,
      title: "Double tampon aux heures creuses",
      text: "Le mardi, ou de 14 h à 17 h : chaque passage compte double ou triple, à l'heure de votre commerce.",
    },
    {
      icon: <PeopleIcon />,
      title: "Vos clients, à vous",
      text: "Recherche par prénom ou téléphone, historique de chaque carte, clients absents depuis 30, 60 ou 90 jours, export en CSV.",
    },
    {
      icon: <SignpostIcon />,
      title: "Des groupes prêts à l'emploi",
      text: "Nouveaux, fidèles, proches d'une récompense, à risque, perdus : vous voyez qui ils sont et vous leur écrivez en une campagne.",
      pro: true,
    },
    {
      icon: <ShieldIcon />,
      title: "Alertes de sécurité",
      text: "Tampons en boucle sur une carte, employé atypique, PIN faux à répétition, annulations répétées, tablette retirée : tout est signalé.",
      pro: true,
    },
    {
      icon: <IdBadgeIcon />,
      title: "Une équipe, des codes PIN",
      text: "Chaque tampon est signé par l'employé qui l'a donné. Jusqu'à 3 employés en Essentiel, illimités en Pro.",
    },
  ];
  return (
    <section id="patron" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 pt-24 sm:px-6 sm:pt-32">
      <SectionTitle
        eyebrow="Pour le patron"
        title="tout se pilote depuis votre tableau de bord"
        text="Sur ordinateur ou sur téléphone : qui revient, qui ne revient plus, votre programme à vos règles, et ce qui se passe au comptoir."
      />
      <div className="reveal mt-12 rounded-[2rem] bg-pastel p-4 sm:p-8">
        <div aria-hidden className="rounded-[1.5rem] bg-surface p-5 shadow-[var(--elevation-raised)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-2xl font-bold tracking-[-0.02em]">Activité</p>
              <p className="text-sm text-muted">Ce qui se passe chez Café du Centre.</p>
            </div>
            <div className="flex rounded-full bg-fill p-1 text-sm">
              {["7 jours", "30 jours", "90 jours"].map((range) => (
                <span key={range} className={`rounded-full px-3 py-1 ${range === "30 jours" ? "bg-thumb font-semibold shadow-[var(--elevation-thumb)]" : "text-muted"}`}>
                  {range}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-2xl bg-paper p-4">
                <p className="text-sm text-muted">{tile.label}</p>
                <p className="mt-1 text-3xl font-bold tracking-[-0.03em] tabular-nums">{tile.value}</p>
                <p className="text-xs text-muted">{tile.hint}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {features.map((feature) => (
          <div key={feature.title} className="reveal flex flex-col gap-3 rounded-[1.75rem] bg-surface p-7 shadow-[var(--elevation-card)]">
            <span aria-hidden className="flex size-11 items-center justify-center rounded-xl bg-ink text-surface [&>svg]:size-6">
              {feature.icon}
            </span>
            <h3 className="flex flex-wrap items-center gap-2 text-xl font-semibold tracking-[-0.01em]">
              {feature.title}
              {feature.pro && <ProBadge />}
            </h3>
            <p className="text-muted">{feature.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Tarifs
// ---------------------------------------------------------------------------------------------

function Pricing() {
  const terms = ["30 jours d'essai, sans carte bancaire", "Mensuel sans engagement", "Carte ou prélèvement SEPA"];
  return (
    <section id="tarifs" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 pt-24 sm:px-6 sm:pt-32">
      <SectionTitle
        eyebrow="Tarifs"
        title="des tarifs simples"
        text="Un abonnement par commerce, sans matériel à acheter. Clients illimités dans les deux offres."
      />
      <div className="mx-auto mt-12 grid max-w-4xl items-stretch gap-4 md:grid-cols-2">
        {PLANS.map((plan) => {
          const dark = plan.id === "pro";
          const highlights = PLAN_HIGHLIGHTS[plan.id];
          const muted = dark ? "text-zinc-400" : "text-muted";
          return (
            <div
              key={plan.id}
              className={`reveal relative flex flex-col gap-6 overflow-hidden rounded-[2rem] p-8 ${
                dark ? "bg-black text-white ring-1 ring-white/10" : "bg-surface text-ink shadow-[var(--elevation-card)]"
              }`}
            >
              {dark && (
                <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_100%_0%,rgb(255_196_70/0.28),transparent_70%)]" />
              )}
              <div className="relative flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xl font-semibold">{plan.name}</h3>
                  {dark && <span className="rounded-full bg-highlight px-3 py-1 text-xs font-bold text-zinc-900">Recommandé</span>}
                </div>
                <p className={muted}>{plan.pitch}</p>
                <p className="mt-2 flex items-baseline gap-2">
                  <span className="text-6xl font-bold tracking-[-0.05em] tabular-nums">{plan.month} €</span>
                  <span className={muted}>HT / mois</span>
                </p>
                <p className={`text-sm ${muted}`}>
                  ou {plan.year} € HT par an, soit {Math.round(plan.year / 12)} € par mois
                </p>
                <p>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${
                      dark ? "bg-highlight/15 text-highlight" : "bg-success-soft text-success"
                    }`}
                  >
                    {`En annuel : ${yearlySaving(plan)}\u00a0€ économisés`}
                  </span>
                </p>
              </div>
              <div className="relative">
                {dark ? (
                  <Link
                    href="/dashboard"
                    className="inline-flex h-11 items-center rounded-[10px] bg-white px-5 text-[15px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-200 active:scale-[0.97]"
                  >
                    Essayer Pro 30 jours
                  </Link>
                ) : (
                  <CtaLink href="/dashboard">Essayer 30 jours</CtaLink>
                )}
              </div>
              <div className={`relative flex flex-col gap-3 border-t pt-6 ${dark ? "border-white/10" : "border-line"}`}>
                <p className="text-sm font-semibold">{highlights.intro}</p>
                <ul className="flex flex-col gap-2.5">
                  {highlights.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[15px]">
                      <CheckIcon className={`mt-0.5 size-5 shrink-0 ${dark ? "text-highlight" : "text-success"}`} />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}
      </div>
      <ul className="reveal mx-auto mt-6 flex max-w-4xl flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted">
        {terms.map((term) => (
          <li key={term} className="flex items-center gap-2">
            <CheckIcon className="size-4 text-success" />
            {term}
          </li>
        ))}
      </ul>
      <p className="reveal mt-3 flex items-center justify-center gap-2 text-center text-sm text-muted">
        <ShieldIcon className="size-4 shrink-0" />
        Un impayé ne coupe jamais le comptoir ni les cartes de vos clients.
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Questions fréquentes
// ---------------------------------------------------------------------------------------------

function Questions() {
  return (
    <section id="questions" className="mx-auto grid w-full max-w-6xl scroll-mt-20 gap-12 px-4 pt-24 sm:px-6 sm:pt-32 lg:grid-cols-2 lg:gap-20">
      <div className="reveal flex flex-col items-start gap-6">
        <h2 className="text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.04] font-bold tracking-[-0.045em]">Questions fréquentes</h2>
        <p className="text-lg text-muted">Tout ce qu&apos;il faut savoir avant de commencer.</p>
        <div className="flex w-full flex-col items-start gap-4 rounded-[1.75rem] bg-surface p-7 shadow-[var(--elevation-card)]">
          <h3 className="text-2xl font-medium tracking-[-0.02em]">Besoin d&apos;aide pour lancer votre programme ?</h3>
          <p className="text-muted">Des modèles prêts pour votre métier, une affiche QR à imprimer, et votre comptoir prêt en quelques minutes.</p>
          <CtaLink href="/dashboard">Essayer 30 jours</CtaLink>
        </div>
      </div>
      <div className="reveal divide-y divide-line border-y border-line">
        {FAQ.map((item) => (
          <details key={item.q} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-lg font-medium [&::-webkit-details-marker]:hidden">
              {item.q}
              <ChevronDownIcon className="size-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" />
            </summary>
            <p className="-mt-2 pr-10 pb-6 text-muted">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Dernier appel
// ---------------------------------------------------------------------------------------------

function FinalCall() {
  const tiles = [
    { value: "30 jours", label: "d'essai gratuit" },
    { value: "0 appli", label: "à installer pour vos clients" },
    { value: String(CARD_TEMPLATES.length), label: "modèles de carte" },
  ];
  return (
    <section className="px-3 pt-24 pb-24 sm:px-6 sm:pt-32">
      <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] bg-surface shadow-[var(--elevation-card)]">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[380px] [mask-image:linear-gradient(to_bottom,#000_10%,transparent_80%)]">
          <div className="absolute -top-28 left-1/2 grid w-[1100px] -translate-x-1/2 -rotate-[10deg] grid-cols-4 gap-5 opacity-60">
            {[...SHOWCASE, ...SHOWCASE.slice(0, 4)].map((card, i) => (
              <MiniCard key={`${card.template}-${i}`} card={card} />
            ))}
          </div>
        </div>
        <div className="relative flex flex-col items-center gap-6 px-6 pt-40 pb-14 text-center sm:pt-48">
          <span aria-hidden className="flex size-24 items-center justify-center rounded-[1.75rem] bg-surface shadow-[var(--elevation-raised)]">
            <span className="flex size-16 items-center justify-center rounded-2xl bg-ink text-surface">
              <TicketIcon className="size-9" />
            </span>
          </span>
          <h2 className="text-[clamp(2rem,4.6vw,3rem)] leading-[1.05] font-bold tracking-[-0.04em]">Prêt à ranger les cartes papier ?</h2>
          <div className="grid w-full max-w-2xl gap-3 sm:grid-cols-3">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-2xl bg-surface px-4 py-5 ring-1 ring-line">
                <p className="text-3xl font-bold tracking-[-0.03em] tabular-nums">{tile.value}</p>
                <p className="text-sm text-muted">{tile.label}</p>
              </div>
            ))}
          </div>
          <CtaLink href="/dashboard">Commencer l&apos;essai gratuit</CtaLink>
          <p className="max-w-md text-sm text-muted">Créez votre compte avec votre email : pas de mot de passe, pas de carte bancaire pour l&apos;essai.</p>
        </div>
      </div>
    </section>
  );
}

function MiniCard({ card }: { card: MiniCardData }) {
  return (
    <LoyaltyCard
      merchantName={card.merchant}
      design={templateDesign(card.template)}
      logoUrl={null}
      bannerUrl={null}
      state={card.state}
      rewardLabel={card.reward}
      firstName={card.firstName}
    />
  );
}
