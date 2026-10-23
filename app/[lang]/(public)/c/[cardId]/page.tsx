import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { CardView } from "./card-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("public");
  // Carte personnelle d'un client : jamais dans les moteurs de recherche.
  return { title: t("card.title"), robots: { index: false } };
}

// Carte web du client (cookie fp_customer) : QR code à présenter, ajout au Wallet.
export default function CustomerCardPage({ params }: PageProps<"/[lang]/c/[cardId]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6">
      <Suspense fallback={<PageSpinner />}>
        <CardWithId params={params} />
      </Suspense>
    </main>
  );
}

async function CardWithId({ params }: { params: PageProps<"/[lang]/c/[cardId]">["params"] }) {
  const { cardId } = await params;
  return <CardView cardId={cardId} />;
}
