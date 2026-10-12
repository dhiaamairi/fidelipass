import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { BillingView } from "./billing-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Abonnement" };

export default function BillingPage({ searchParams }: PageProps<"/dashboard/abonnement">) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <BillingWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function BillingWithParams({ searchParams }: { searchParams: PageProps<"/dashboard/abonnement">["searchParams"] }) {
  const { checkout } = await searchParams;
  return <BillingView checkoutDone={checkout === "ok"} />;
}
