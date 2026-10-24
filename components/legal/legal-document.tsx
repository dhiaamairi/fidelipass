// Pages légales de FidéliPass (mentions légales, conditions générales, confidentialité,
// sous-traitance) : textes dans messages/<langue>/legal.json, identité de l'éditeur dans
// lib/legal/entity.ts. Chaque document est une suite de sections s1, s2… ; chaque section a un
// titre, des paragraphes p1, p2… puis, éventuellement, une liste l1, l2…
import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { TRIAL_DAYS } from "@/lib/billing/offer";
import { getT } from "@/lib/i18n/server";
import { LEGAL_DOCS, type LegalDoc } from "@/lib/legal/documents";
import { LEGAL_ENTITY, LEGAL_FIELDS, TERMS_VERSION } from "@/lib/legal/entity";

const MAX_PARTS = 40;

export async function legalMetadata(doc: LegalDoc): Promise<Metadata> {
  const t = await getT("legal");
  return { title: t(`${doc}.meta`) };
}

export async function LegalDocument({ doc }: { doc: LegalDoc }) {
  const t = await getT("legal");
  const missing = t("common.missing");
  const vars = {
    company: LEGAL_ENTITY.name ?? missing,
    email: LEGAL_ENTITY.email ?? missing,
    address: LEGAL_ENTITY.address ?? missing,
    trialDays: TRIAL_DAYS,
  };
  const updated = new Intl.DateTimeFormat(t.locale, { dateStyle: "long", timeZone: "Europe/Paris" }).format(new Date(`${TERMS_VERSION}T12:00:00Z`));

  const sections: { id: string; title: string; paragraphs: string[]; items: string[] }[] = [];
  for (let s = 1; s <= MAX_PARTS; s++) {
    const title = t.dynamic(`${doc}.s${s}.title`, vars);
    if (title === undefined) break;
    const collect = (prefix: "p" | "l") => {
      const out: string[] = [];
      for (let i = 1; i <= MAX_PARTS; i++) {
        const text = t.dynamic(`${doc}.s${s}.${prefix}${i}`, vars);
        if (text === undefined) break;
        out.push(text);
      }
      return out;
    };
    sections.push({ id: `s${s}`, title, paragraphs: collect("p"), items: collect("l") });
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
        <nav aria-label={t("common.nav")} className="flex flex-wrap gap-2">
          {(Object.keys(LEGAL_DOCS) as LegalDoc[]).map((key) => (
            <Link
              key={key}
              href={LEGAL_DOCS[key]}
              aria-current={key === doc ? "page" : undefined}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${
                key === doc ? "bg-ink text-surface" : "bg-surface text-muted shadow-[var(--elevation-card)] hover:text-ink"
              }`}
            >
              {t(`nav.${key}`)}
            </Link>
          ))}
        </nav>

        <header className="flex flex-col gap-2">
          <h1 className="text-4xl font-bold">{t(`${doc}.title`)}</h1>
          <p className="text-lg text-muted">{t(`${doc}.subtitle`)}</p>
          <p className="text-sm text-muted">{t("common.updated", { date: updated })}</p>
        </header>

        {doc === "notice" && (
          <section className="rounded-2xl bg-surface p-5 shadow-[var(--elevation-card)]">
            <h2 className="text-lg font-semibold">{t("notice.publisherTitle")}</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[12rem_1fr]">
              {LEGAL_FIELDS.map((field) => (
                <div key={field} className="contents">
                  <dt className="font-medium text-ink">{t(`notice.fields.${field}`)}</dt>
                  <dd className="text-muted">{LEGAL_ENTITY[field] ?? missing}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        <div className="flex flex-col gap-4">
          {sections.map((section) => (
            <section key={section.id} id={section.id} className="rounded-2xl bg-surface p-5 shadow-[var(--elevation-card)]">
              <h2 className="text-lg font-semibold">{section.title}</h2>
              {section.paragraphs.map((text, i) => (
                <p key={i} className="mt-2 leading-relaxed text-muted">
                  {text}
                </p>
              ))}
              {section.items.length > 0 && (
                <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 leading-relaxed text-muted">
                  {section.items.map((text, i) => (
                    <li key={i}>{text}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
