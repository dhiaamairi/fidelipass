import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { EnrollFlow } from "./enroll-flow";

// Page d'inscription d'un commerce (QR code au comptoir → /{slug}).
// Hors des moteurs de recherche : on y arrive par le QR ou l'autocollant du commerce, et une adresse
// inconnue y affiche « commerce introuvable » côté navigateur (statut 200, la page ne lit pas la base).
export const metadata: Metadata = { robots: { index: false } };

export default function MerchantEnrollPage({ params }: PageProps<"/[lang]/[slug]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6">
      <Suspense fallback={<PageSpinner />}>
        <EnrollWithSlug params={params} />
      </Suspense>
    </main>
  );
}

async function EnrollWithSlug({ params }: { params: PageProps<"/[lang]/[slug]">["params"] }) {
  const { slug } = await params;
  return <EnrollFlow slug={slug} />;
}
