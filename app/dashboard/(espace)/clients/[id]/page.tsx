import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { CustomerDetailView } from "./customer-detail-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Fiche client" };

export default function CustomerDetailPage({ params }: PageProps<"/dashboard/clients/[id]">) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <CustomerWithId params={params} />
    </Suspense>
  );
}

async function CustomerWithId({ params }: { params: PageProps<"/dashboard/clients/[id]">["params"] }) {
  const { id } = await params;
  return <CustomerDetailView id={id} />;
}
