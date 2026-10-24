import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { buttonClass } from "@/components/ui";
import { TRIAL_DAYS } from "@/lib/billing/offer";
import { getT } from "@/lib/i18n/server";
import { LEGAL_ENTITY } from "@/lib/legal/entity";

// Centre d'aide : démarrer, installer le comptoir, répondre aux clients, connexion, contact.
// Textes dans messages/<langue>/help.json ; l'adresse de contact est celle des mentions légales.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("help");
  return { title: t("meta") };
}

const STEPS = [1, 2, 3, 4, 5] as const;
const LIST_SECTIONS = [
  { id: "comptoir", key: "counter", items: 5 },
  { id: "clients", key: "customers", items: 4 },
  { id: "connexion", key: "login", items: 4 },
] as const;

export default async function HelpPage() {
  const t = await getT("help");
  const legal = await getT("legal");
  const email = LEGAL_ENTITY.email ?? legal("common.missing");
  const nav = [
    { href: "#demarrer", label: t("nav.start") },
    { href: "#comptoir", label: t("nav.counter") },
    { href: "#clients", label: t("nav.customers") },
    { href: "#connexion", label: t("nav.login") },
    { href: "#contact", label: t("nav.contact") },
  ];
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
        <header className="flex flex-col gap-2">
          <h1 className="text-4xl font-bold">{t("title")}</h1>
          <p className="text-lg text-muted">{t("subtitle")}</p>
        </header>

        <nav aria-label={t("nav.label")} className="flex flex-wrap gap-2">
          {nav.map((item) => (
            <a key={item.href} href={item.href} className="rounded-full bg-surface px-3.5 py-1.5 text-sm font-medium text-muted shadow-[var(--elevation-card)] hover:text-ink">
              {item.label}
            </a>
          ))}
        </nav>

        <section id="demarrer" className="scroll-mt-20 rounded-2xl bg-surface p-5 shadow-[var(--elevation-card)]">
          <h2 className="text-xl font-semibold">{t("start.title")}</h2>
          <ol className="mt-4 flex flex-col gap-4">
            {STEPS.map((n) => (
              <li key={n} className="flex gap-4">
                <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-surface">
                  {n}
                </span>
                <div>
                  <p className="font-semibold">
                    <span className="sr-only">{t("start.step", { n })} : </span>
                    {t(`start.s${n}.title`)}
                  </p>
                  <p className="mt-1 leading-relaxed text-muted">{t(`start.s${n}.text`, { days: TRIAL_DAYS })}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/dashboard/inscription" className={`${buttonClass("primary")} rounded-full px-5`}>
              {t("cta")}
            </Link>
            <Link href="/tarifs" className={`${buttonClass("secondary")} rounded-full px-5`}>
              {t("pricing")}
            </Link>
          </div>
        </section>

        {LIST_SECTIONS.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-20 rounded-2xl bg-surface p-5 shadow-[var(--elevation-card)]">
            <h2 className="text-xl font-semibold">{t(`${section.key}.title`)}</h2>
            <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 leading-relaxed text-muted">
              {Array.from({ length: section.items }, (_, i) => (
                <li key={i}>{t.dynamic(`${section.key}.l${i + 1}`)}</li>
              ))}
            </ul>
          </section>
        ))}

        <section id="contact" className="scroll-mt-20 rounded-2xl bg-surface p-5 shadow-[var(--elevation-card)]">
          <h2 className="text-xl font-semibold">{t("contact.title")}</h2>
          <p className="mt-2 leading-relaxed text-muted">{t("contact.text", { email })}</p>
          <p className="mt-2 leading-relaxed text-muted">{t("contact.report")}</p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
