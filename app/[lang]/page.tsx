import Link from "next/link";
import type { ReactNode } from "react";
import { CardCarousel } from "@/components/home/card-carousel";
import { CardMarquee } from "@/components/home/card-marquee";
import { CtaLink, HomeFooter, HomeHeader } from "@/components/home/chrome";
import {
  customMessageExample,
  faq,
  heroCards,
  journey,
  moreCards,
  notices,
  showcase,
  stats,
  templateDesign,
  trades,
  weeklyReport,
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
import { TRIAL_DAYS } from "@/lib/billing/offer";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { planHighlights, planName, planPitch, PLANS, yearlySaving } from "@/lib/client/dashboard";
import { getT } from "@/lib/i18n/server";

const trial = { days: TRIAL_DAYS };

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
        <Journey />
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

async function ProBadge() {
  const t = await getT("home");
  return <span className="rounded-full bg-violet-500/12 px-2 py-0.5 text-xs font-semibold text-violet-700 dark:text-violet-300">{t("proBadge")}</span>;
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

async function Hero() {
  const t = await getT("home");
  const cards = heroCards(t);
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
              {t("hero.titleBefore")} <RotatingWord words={trades(t)} label={t("hero.tradesLabel")} className="text-highlight" />
              {t("hero.titleAfter") && ` ${t("hero.titleAfter")}`}
            </h1>
            <p className="max-w-xl text-lg text-zinc-300 sm:text-xl">{t("hero.subtitle")}</p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/dashboard/inscription"
                className="inline-flex h-11 items-center rounded-[10px] bg-white px-5 text-[15px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-200 active:scale-[0.97]"
              >
                {t("nav.try", trial)}
              </Link>
              <CtaLink href="/counter" onDark>
                {t("hero.openCounter")}
              </CtaLink>
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-400">
              {[t("hero.perk1", trial), t("hero.perk2"), t("hero.perk3")].map((item) => (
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
              card={cards.back}
              design={templateDesign(cards.back.template)}
              className="parallax-back absolute top-14 left-1/2 z-0 translate-x-[2%] [--phone-zoom:0.53] sm:[--phone-zoom:0.62] lg:top-32 lg:right-2 lg:left-auto lg:translate-x-0"
            />
            <WalletPhone
              card={cards.front}
              design={templateDesign(cards.front.template)}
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

async function Marquee() {
  const t = await getT("home");
  const withDesign = (cards: MiniCardData[]) => cards.map((card) => ({ ...card, design: templateDesign(card.template) }));
  return (
    <section className="pt-14 sm:pt-20">
      <p className="reveal px-4 text-center text-sm font-medium text-muted">{t("marquee.text", { count: CARD_TEMPLATES.length })}</p>
      <div className="mt-6">
        <CardMarquee rows={[withDesign(showcase(t)), withDesign(moreCards(t))]} />
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Le problème : faire revenir
// ---------------------------------------------------------------------------------------------

async function Problem() {
  const t = await getT("home");
  return (
    <section className="mx-auto w-full max-w-6xl px-4 pt-20 sm:px-6 sm:pt-28">
      <SectionTitle
        title={
          <>
            {t("problem.titleBefore")} <span aria-hidden>→</span> {t("problem.titleAfter")}
          </>
        }
        text={t("problem.text")}
      />
      <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {stats(t).map((stat) => (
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

async function HowItWorks() {
  const t = await getT("home");
  return (
    <section id="fonctionnement" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 pt-24 sm:px-6 sm:pt-32">
      <SectionTitle eyebrow={t("how.eyebrow")} title={t("how.title")} text={t("how.text")} />
      <ol className="mt-12 grid gap-4 lg:grid-cols-3">
        <Step n={1} icon={<QrCodeIcon />} tone="violet" title={t("how.s1Title")} visual={<PosterVisual />}>
          {t("how.s1Text")}
        </Step>
        <Step n={2} icon={<TicketIcon />} tone="amber" title={t("how.s2Title")} visual={<StampsVisual />}>
          {t("how.s2Text")}
        </Step>
        <Step n={3} icon={<BellIcon />} tone="sky" title={t("how.s3Title")} visual={<WinbackVisual />}>
          {t("how.s3Text")}
        </Step>
      </ol>
    </section>
  );
}

async function Step({ n, icon, tone, title, visual, children }: { n: number; icon: ReactNode; tone: "violet" | "amber" | "sky"; title: string; visual: ReactNode; children: ReactNode }) {
  const t = await getT("home");
  return (
    <li className="reveal flex flex-col gap-5 overflow-hidden rounded-[2rem] bg-surface p-7 shadow-[var(--elevation-card)] sm:p-8">
      <div className="flex items-center justify-between">
        <AppIcon tone={tone}>{icon}</AppIcon>
        <span className="rounded-full bg-fill px-3 py-1 text-sm font-semibold text-muted tabular-nums">{t("how.step", { n })}</span>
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

async function PosterVisual() {
  const t = await getT("home");
  return (
    <div className="mx-auto flex w-40 flex-col items-center gap-2 rounded-xl bg-white p-3 text-center text-zinc-900 shadow-[var(--elevation-card)]">
      <p className="text-[9px] font-semibold tracking-[0.16em] text-zinc-500 uppercase">{t("how.posterKicker")}</p>
      <p className="text-sm leading-tight font-bold">{t("showcase.cafe.merchant")}</p>
      <div className="w-24">
        <QrCode value="FidéliPass : affiche d'exemple" label={t("how.posterQr")} />
      </div>
      <p className="text-[10px] font-semibold">{t("how.posterScan")}</p>
    </div>
  );
}

async function StampsVisual() {
  const t = await getT("home");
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
      <span className="rounded-full bg-highlight px-3 py-1 text-xs font-semibold text-on-highlight">{t("how.stampAdded")}</span>
    </div>
  );
}

async function WinbackVisual() {
  const t = await getT("home");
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
            <span className="text-muted"> · {t("how.daysWithout", { days: row.days })}</span>
          </span>
          <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">{t("how.reminderSent")}</span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------------------------
// Parcours d'une carte au défilement
// ---------------------------------------------------------------------------------------------

async function Journey() {
  const t = await getT("home");
  const data = journey(t.locale);
  return (
    <StampJourney
      {...data}
      design={templateDesign(data.card.template)}
      eyebrow={t("journey.eyebrow")}
      title={t("journey.title")}
      now={t("messages.now")}
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Modèles de carte
// ---------------------------------------------------------------------------------------------

async function Templates() {
  const t = await getT("home");
  return (
    <section id="modeles" className="mt-24 scroll-mt-20 bg-paper-deep py-20 sm:mt-32 sm:py-28">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <SectionTitle eyebrow={t("templates.eyebrow")} title={t("templates.title")} text={t("templates.text", { count: CARD_TEMPLATES.length })} />
      </div>
      <div className="mt-12">
        <CardCarousel label={t("templates.carousel")} roleDescription={t("templates.carouselRole")} previous={t("templates.prev")} next={t("templates.next")}>
          {showcase(t).map((card) => (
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

async function Messages() {
  const t = await getT("home");
  const custom = customMessageExample(t.locale);
  const report = weeklyReport(t.locale);
  return (
    <section id="messages" className="scroll-mt-20 px-3 pt-24 sm:px-6 sm:pt-32">
      <div className="mx-auto max-w-6xl rounded-[2rem] bg-surface p-6 shadow-[var(--elevation-card)] sm:p-12">
        <header className="reveal flex flex-col items-center gap-5 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 px-3.5 py-1.5 text-sm font-semibold text-white">
            <SparklesIcon className="size-4" />
            {t("messages.badge")}
          </span>
          <h2 className={TITLE}>
            {t("messages.titleBefore")}{" "}
            <span className="bg-gradient-to-r from-fuchsia-600 via-violet-600 to-teal-500 bg-clip-text text-transparent dark:from-fuchsia-400 dark:via-violet-400 dark:to-teal-300">
              {t("messages.titleHighlight")}
            </span>
            {t("messages.titleAfter") && ` ${t("messages.titleAfter")}`}
          </h2>
          <p className="max-w-2xl text-lg text-muted sm:text-xl">{t("messages.text")}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Pill>{t("messages.pill1")}</Pill>
            <Pill>{t("messages.pill2")}</Pill>
            <Pill>{t("messages.pill3")}</Pill>
          </div>
        </header>

        <div className="mt-12 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {notices(t.locale).map((notice) => (
            <div key={notice.title} className="reveal flex flex-col gap-4">
              <Notification header={notice.header} body={notice.body} merchant={t("showcase.cafe.merchant")} now={t("messages.now")} />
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
            <h3 className="text-2xl font-bold tracking-[-0.03em]">{t("messages.customTitle")}</h3>
            <p className="text-muted">{t("messages.customText")}</p>
          </div>
          <div aria-hidden className="flex flex-col gap-3 rounded-2xl bg-surface p-4 shadow-[var(--elevation-card)]">
            <p className="rounded-xl bg-fill px-3 py-2 font-mono text-sm">{custom.template}</p>
            <p className="flex items-center gap-2 text-sm text-muted">
              <ChevronDownIcon className="size-4" />
              {t("messages.customBecomes", { name: custom.firstName })}
            </p>
            <p className="rounded-xl bg-violet-500/10 px-3 py-2 text-sm font-semibold">{custom.filled}</p>
          </div>
        </div>

        <div className="reveal mt-12 grid items-center gap-8 rounded-[1.75rem] bg-pastel p-6 sm:p-10 lg:grid-cols-2">
          <div className="flex flex-col items-start gap-4">
            <AppIcon tone="violet">
              <ChartIcon />
            </AppIcon>
            <h3 className="text-3xl font-bold tracking-[-0.03em]">{t("messages.reportTitle")}</h3>
            <p className="text-lg text-muted">{t("messages.reportText")}</p>
          </div>
          <div aria-hidden className="rounded-2xl bg-surface p-5 shadow-[var(--elevation-raised)]">
            <p className="text-xs text-muted">{t("messages.reportFrom")}</p>
            <p className="mt-1 font-semibold">{report.subject}</p>
            <dl className="mt-3 divide-y divide-line">
              {report.lines.map((line) => (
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
function Notification({ header, body, merchant, now }: { header: string; body: string; merchant: string; now: string }) {
  return (
    <div aria-hidden className="rounded-[1.25rem] bg-paper p-4 shadow-[var(--elevation-card)] ring-1 ring-line/60">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className="flex size-5 items-center justify-center rounded-md bg-[#3E2723] text-[10px] font-bold text-white">{merchant.charAt(0)}</span>
        <span className="font-medium tracking-wide uppercase">{merchant}</span>
        <span className="ml-auto">{now}</span>
      </div>
      <p className="mt-2 font-semibold">{header}</p>
      <p className="text-[15px]">{body}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Comptoir
// ---------------------------------------------------------------------------------------------

async function Counter() {
  const t = await getT("home");
  const chips = [
    { icon: <TabletIcon />, label: t("counter.chipDevice") },
    { icon: <IdBadgeIcon />, label: t("counter.chipPin") },
    { icon: <UndoIcon />, label: t("counter.chipUndo") },
    { icon: <ShieldIcon />, label: t("counter.chipNoDouble") },
    { icon: <ClockIcon />, label: t("counter.chipOffline") },
  ];
  return (
    <section id="comptoir" className="mt-24 scroll-mt-20 bg-paper-deep py-20 sm:mt-32 sm:py-28">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="reveal mx-auto">
          <CounterPhone
            className="[--phone-zoom:0.64] sm:[--phone-zoom:0.69]"
            labels={{
              label: t("counter.phoneLabel"),
              staff: t("counter.phoneStaff"),
              switch: t("counter.phoneSwitch"),
              customer: t("counter.phoneCustomer"),
              progress: t("counter.phoneProgress"),
              added: t("counter.phoneAdded"),
              undo: t("counter.phoneUndo"),
              addStamp: t("counter.phoneAddStamp"),
            }}
          />
        </div>
        <div className="flex flex-col items-start gap-6">
          <SectionTitle
            center={false}
            eyebrow={t("counter.eyebrow")}
            title={t("counter.title")}
            text={t("counter.text")}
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
                {t("counter.qrTitle")}
                <ProBadge />
              </p>
              <p className="text-[15px] text-muted">{t("counter.qrText")}</p>
            </div>
          </div>
          <p className="reveal text-[15px] text-muted">{t("counter.offlineText")}</p>
          <CtaLink href="/counter" className="reveal">
            {t("counter.open")}
          </CtaLink>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Tableau de bord du patron
// ---------------------------------------------------------------------------------------------

async function Dashboard() {
  const t = await getT("home");
  const tiles = [
    { label: t("dashboard.tileVisits"), value: "128", hint: t("dashboard.over30") },
    { label: t("dashboard.tileNew"), value: "23", hint: t("dashboard.over30") },
    { label: t("dashboard.tileRewards"), value: "11", hint: t("dashboard.given") },
    { label: t("dashboard.tileReturn"), value: t("dashboard.returnValue"), hint: t("dashboard.returned") },
  ];
  const features: { icon: ReactNode; title: string; text: string; pro?: boolean }[] = [
    { icon: <TicketIcon />, title: t("dashboard.f1Title"), text: t("dashboard.f1Text") },
    { icon: <BoltIcon />, title: t("dashboard.f2Title"), text: t("dashboard.f2Text") },
    { icon: <PeopleIcon />, title: t("dashboard.f3Title"), text: t("dashboard.f3Text") },
    { icon: <SignpostIcon />, title: t("dashboard.f4Title"), text: t("dashboard.f4Text"), pro: true },
    { icon: <ShieldIcon />, title: t("dashboard.f5Title"), text: t("dashboard.f5Text"), pro: true },
    { icon: <IdBadgeIcon />, title: t("dashboard.f6Title"), text: t("dashboard.f6Text") },
  ];
  const ranges = [t("dashboard.range7"), t("dashboard.range30"), t("dashboard.range90")];
  return (
    <section id="patron" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 pt-24 sm:px-6 sm:pt-32">
      <SectionTitle eyebrow={t("dashboard.eyebrow")} title={t("dashboard.title")} text={t("dashboard.text")} />
      <div className="reveal mt-12 rounded-[2rem] bg-pastel p-4 sm:p-8">
        <div aria-hidden className="rounded-[1.5rem] bg-surface p-5 shadow-[var(--elevation-raised)] sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-2xl font-bold tracking-[-0.02em]">{t("dashboard.activity")}</p>
              <p className="text-sm text-muted">{t("dashboard.activityText", { merchant: t("showcase.cafe.merchant") })}</p>
            </div>
            <div className="flex rounded-full bg-fill p-1 text-sm">
              {ranges.map((range, i) => (
                <span key={range} className={`rounded-full px-3 py-1 ${i === 1 ? "bg-thumb font-semibold shadow-[var(--elevation-thumb)]" : "text-muted"}`}>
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

async function Pricing() {
  const t = await getT("home");
  const common = await getT("common");
  const terms = [t("pricing.included1", trial), t("pricing.included2"), t("pricing.included3")];
  return (
    <section id="tarifs" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 pt-24 sm:px-6 sm:pt-32">
      <SectionTitle eyebrow={t("pricing.eyebrow")} title={t("pricing.title")} text={t("pricing.text")} />
      <div className="mx-auto mt-12 grid max-w-4xl items-stretch gap-4 md:grid-cols-2">
        {PLANS.map((plan) => {
          const dark = plan.id === "pro";
          const highlights = planHighlights(plan.id, common);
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
                  <h3 className="text-xl font-semibold">{planName(plan.id, common)}</h3>
                  {dark && <span className="rounded-full bg-highlight px-3 py-1 text-xs font-bold text-zinc-900">{t("pricing.recommended")}</span>}
                </div>
                <p className={muted}>{planPitch(plan.id, common)}</p>
                <p className="mt-2 flex items-baseline gap-2">
                  <span className="text-6xl font-bold tracking-[-0.05em] tabular-nums">{t("pricing.price", { price: plan.month })}</span>
                  <span className={muted}>{t("pricing.perMonth")}</span>
                </p>
                <p className={`text-sm ${muted}`}>{t("pricing.yearly", { year: plan.year, month: Math.round(plan.year / 12) })}</p>
                <p>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${
                      dark ? "bg-highlight/15 text-highlight" : "bg-success-soft text-success"
                    }`}
                  >
                    {t("pricing.yearlySaving", { amount: yearlySaving(plan) })}
                  </span>
                </p>
              </div>
              <div className="relative">
                {dark ? (
                  <Link
                    href="/dashboard/inscription"
                    className="inline-flex h-11 items-center rounded-[10px] bg-white px-5 text-[15px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-200 active:scale-[0.97]"
                  >
                    {t("pricing.tryPro", trial)}
                  </Link>
                ) : (
                  <CtaLink href="/dashboard/inscription">{t("nav.try", trial)}</CtaLink>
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
        {t("pricing.note")}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Questions fréquentes
// ---------------------------------------------------------------------------------------------

async function Questions() {
  const t = await getT("home");
  return (
    <section id="questions" className="mx-auto grid w-full max-w-6xl scroll-mt-20 gap-12 px-4 pt-24 sm:px-6 sm:pt-32 lg:grid-cols-2 lg:gap-20">
      <div className="reveal flex flex-col items-start gap-6">
        <h2 className="text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.04] font-bold tracking-[-0.045em]">{t("questions.title")}</h2>
        <p className="text-lg text-muted">{t("questions.text")}</p>
        <div className="flex w-full flex-col items-start gap-4 rounded-[1.75rem] bg-surface p-7 shadow-[var(--elevation-card)]">
          <h3 className="text-2xl font-medium tracking-[-0.02em]">{t("questions.helpTitle")}</h3>
          <p className="text-muted">{t("questions.helpText")}</p>
          <CtaLink href="/dashboard/inscription">{t("nav.try", trial)}</CtaLink>
        </div>
      </div>
      <div className="reveal divide-y divide-line border-y border-line">
        {faq(t).map((item) => (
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

async function FinalCall() {
  const t = await getT("home");
  const cards = showcase(t);
  const tiles = [
    { value: t("final.trialValue", trial), label: t("final.trialLabel") },
    { value: t("final.appValue"), label: t("final.appLabel") },
    { value: String(CARD_TEMPLATES.length), label: t("final.templatesLabel") },
  ];
  return (
    <section className="px-3 pt-24 pb-24 sm:px-6 sm:pt-32">
      <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] bg-surface shadow-[var(--elevation-card)]">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[380px] [mask-image:linear-gradient(to_bottom,#000_10%,transparent_80%)]">
          <div className="absolute -top-28 left-1/2 grid w-[1100px] -translate-x-1/2 -rotate-[10deg] grid-cols-4 gap-5 opacity-60">
            {[...cards, ...cards.slice(0, 4)].map((card, i) => (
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
          <h2 className="text-[clamp(2rem,4.6vw,3rem)] leading-[1.05] font-bold tracking-[-0.04em]">{t("final.title")}</h2>
          <div className="grid w-full max-w-2xl gap-3 sm:grid-cols-3">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-2xl bg-surface px-4 py-5 ring-1 ring-line">
                <p className="text-3xl font-bold tracking-[-0.03em] tabular-nums">{tile.value}</p>
                <p className="text-sm text-muted">{tile.label}</p>
              </div>
            ))}
          </div>
          <CtaLink href="/dashboard/inscription">{t("final.cta")}</CtaLink>
          <p className="max-w-md text-sm text-muted">{t("final.note")}</p>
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
