import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon, XMarkIcon } from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { buttonClass } from "@/components/ui";
import { TRIAL_DAYS } from "@/lib/billing/offer";
import { PLAN_FEATURES, planFeatureLabel, planHighlights, planName, planPitch, PLANS, yearlySaving } from "@/lib/client/dashboard";
import { getT } from "@/lib/i18n/server";

// Page Tarifs : les deux offres, le comparatif complet et les questions sur l'abonnement. Même
// contenu que la page d'accueil et l'espace Abonnement (lib/client/dashboard.ts), une seule source.
const trial = { days: TRIAL_DAYS };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("home");
  return { title: t("pricingPage.meta") };
}

const FAQ = [1, 2, 3, 4, 5, 6] as const;

export default async function PricingPage() {
  const t = await getT("home");
  const common = await getT("common");
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-10 sm:px-6">
        <header className="flex flex-col gap-2">
          <h1 className="text-4xl font-bold">{t("pricingPage.title")}</h1>
          <p className="max-w-2xl text-lg text-muted">{t("pricingPage.subtitle", trial)}</p>
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          {PLANS.map((plan) => {
            const highlights = planHighlights(plan.id, common);
            return (
              <section key={plan.id} className="flex flex-col gap-5 rounded-2xl bg-surface p-6 shadow-[var(--elevation-card)]">
                <div className="flex flex-col gap-1">
                  <h2 className="flex items-center gap-2 text-xl font-semibold">
                    {planName(plan.id, common)}
                    {plan.id === "pro" && <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand">{t("pricing.recommended")}</span>}
                  </h2>
                  <p className="text-muted">{planPitch(plan.id, common)}</p>
                </div>
                <div>
                  <p className="flex items-baseline gap-2">
                    <span className="text-5xl font-bold tabular-nums">{t("pricing.price", { price: plan.month })}</span>
                    <span className="text-muted">{t("pricing.perMonth")}</span>
                  </p>
                  <p className="mt-1 text-sm text-muted">{t("pricing.yearly", { year: plan.year, month: Math.round(plan.year / 12) })}</p>
                  <p className="mt-1 text-sm font-semibold text-success">{t("pricing.yearlySaving", { amount: yearlySaving(plan) })}</p>
                </div>
                <Link href="/dashboard/inscription" className={`${buttonClass(plan.id === "pro" ? "primary" : "secondary")} h-11 self-start rounded-full px-5`}>
                  {plan.id === "pro" ? t("pricing.tryPro", trial) : t("nav.try", trial)}
                </Link>
                <div className="flex flex-col gap-2 border-t border-line pt-4">
                  <p className="text-sm font-semibold">{highlights.intro}</p>
                  <ul className="flex flex-col gap-2">
                    {highlights.items.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-[15px]">
                        <CheckIcon className="mt-0.5 size-5 shrink-0 text-success" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            );
          })}
        </div>
        <p className="text-sm text-muted">{t("pricing.note")}</p>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold">{t("pricingPage.compareTitle")}</h2>
          <div className="overflow-x-auto rounded-2xl bg-surface shadow-[var(--elevation-card)]">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="px-3 py-3 font-semibold sm:px-4">
                    {t("pricingPage.feature")}
                  </th>
                  {PLANS.map((plan) => (
                    <th key={plan.id} scope="col" className="w-20 px-2 py-3 text-center font-semibold sm:w-32 sm:px-4">
                      {planName(plan.id, common)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PLAN_FEATURES.map((feature) => (
                  <tr key={feature.id} className="border-b border-line last:border-0">
                    <th scope="row" className="px-3 py-3 font-normal sm:px-4">
                      {planFeatureLabel(feature.id, common)}
                    </th>
                    {PLANS.map((plan) => {
                      const value = feature[plan.id];
                      return (
                        <td key={plan.id} className="px-2 py-3 text-center sm:px-4">
                          {value === true ? (
                            <CheckIcon className="inline size-5 text-success" role="img" aria-hidden={false} aria-label={t("pricingPage.included")} />
                          ) : value === false ? (
                            <XMarkIcon className="inline size-5 text-muted" role="img" aria-hidden={false} aria-label={t("pricingPage.notIncluded")} />
                          ) : value === "unlimited" ? (
                            common("offers.unlimited")
                          ) : (
                            <span className="tabular-nums">{value}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold">{t("pricingPage.faqTitle")}</h2>
          <div className="divide-y divide-line rounded-2xl bg-surface shadow-[var(--elevation-card)]">
            {FAQ.map((n) => (
              <details key={n} className="group px-5 py-4">
                <summary className="cursor-pointer list-none font-medium marker:hidden">{t(`pricingPage.q${n}`)}</summary>
                <p className="mt-2 leading-relaxed text-muted">{t(`pricingPage.a${n}`, trial)}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
