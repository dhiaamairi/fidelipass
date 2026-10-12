import type { ReactNode } from "react";
import { ShieldIcon } from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { Alert } from "@/components/ui";

export const metadata = { title: "Confidentialité" };

// PROVISOIRE : texte à faire valider par un juriste avant la mise en ligne (RGPD).
export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6">
        <header className="flex flex-col gap-3">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <ShieldIcon className="size-7" />
          </span>
          <h1 className="text-4xl font-bold">Vos données</h1>
          <p className="text-lg text-muted">Ce que votre carte de fidélité garde sur vous, et comment l&apos;effacer.</p>
        </header>

        <div className="flex flex-col gap-4">
          <Block title="Qui en est responsable">
            Votre carte de fidélité est proposée par le commerce chez qui vous vous êtes inscrit, qui est responsable du traitement de vos
            données. FidéliPass héberge la carte pour lui, en Europe.
          </Block>
          <Block title="Ce qui est conservé">
            Votre prénom, votre numéro de téléphone (pour retrouver votre carte) et l&apos;historique de vos passages. Ces données ne sont
            jamais partagées avec un autre commerce.
          </Block>
          <Block title="Les offres">
            Vous recevez des offres sur votre carte seulement si vous l&apos;avez accepté à l&apos;inscription.
          </Block>
          <Block title="Effacer vos données">
            À tout moment depuis votre carte, avec « Supprimer mes données ». Sans visite pendant 3 ans, elles sont effacées
            automatiquement.
          </Block>
        </div>

        <Alert tone="warning">
          Page provisoire : la politique de confidentialité complète (coordonnées du responsable, durées, droits, sous-traitants) doit être
          rédigée avec un juriste avant la mise en ligne.
        </Alert>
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
