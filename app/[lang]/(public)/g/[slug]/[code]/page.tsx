import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { GiftCardView } from "./gift-card-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("public");
  // Le code de la carte est dans l'adresse : jamais dans les moteurs de recherche.
  return { title: t("giftCard.meta"), robots: { index: false } };
}

// Carte cadeau d'un commerce (lien et QR remis à la vente) : solde, fin de validité, QR à présenter.
export default function GiftCardPage({ params }: PageProps<"/[lang]/g/[slug]/[code]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6">
      <Suspense fallback={<PageSpinner />}>
        <GiftCardWithParams params={params} />
      </Suspense>
    </main>
  );
}

async function GiftCardWithParams({ params }: { params: PageProps<"/[lang]/g/[slug]/[code]">["params"] }) {
  const { slug, code } = await params;
  return <GiftCardView slug={slug} code={code} />;
}
