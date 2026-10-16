import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ShieldIcon } from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Alert } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("home");
  return { title: t("privacy.meta") };
}

// PROVISOIRE : texte à faire valider par un juriste avant la mise en ligne (RGPD).
export default async function PrivacyPage() {
  const t = await getT("home");
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
        <header className="flex flex-col gap-3">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <ShieldIcon className="size-7" />
          </span>
          <h1 className="text-4xl font-bold">{t("privacy.title")}</h1>
          <p className="text-lg text-muted">{t("privacy.subtitle")}</p>
        </header>

        <div className="flex flex-col gap-4">
          {([1, 2, 3, 4, 5] as const).map((n) => (
            <Block key={n} title={t(`privacy.b${n}Title`)}>
              {t(`privacy.b${n}Text`)}
            </Block>
          ))}
        </div>

        <Alert tone="warning">{t("privacy.provisional")}</Alert>
      </main>
      <SiteFooter />
    </>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-5 shadow-[var(--elevation-card)]">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1.5 leading-relaxed text-muted">{children}</p>
    </section>
  );
}
