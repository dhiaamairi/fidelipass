import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { CardView } from "./card-view";

export const metadata = { title: "Ma carte de fidélité" };

// Carte web du client (cookie fp_customer) : QR code à présenter, ajout au Wallet.
export default function CustomerCardPage({ params }: PageProps<"/c/[cardId]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6">
      <Suspense fallback={<PageSpinner />}>
        <CardWithId params={params} />
      </Suspense>
    </main>
  );
}

async function CardWithId({ params }: { params: PageProps<"/c/[cardId]">["params"] }) {
  const { cardId } = await params;
  return <CardView cardId={cardId} />;
}
