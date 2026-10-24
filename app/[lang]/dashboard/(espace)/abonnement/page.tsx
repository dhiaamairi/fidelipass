import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { BillingView } from "./billing-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("dashboard");
  return { title: t("meta.billing") };
}

export default function BillingPage({ searchParams }: PageProps<"/[lang]/dashboard/abonnement">) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <BillingWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function BillingWithParams({ searchParams }: { searchParams: PageProps<"/[lang]/dashboard/abonnement">["searchParams"] }) {
  const { checkout } = await searchParams;
  return <BillingView checkoutDone={checkout === "ok"} />;
}
