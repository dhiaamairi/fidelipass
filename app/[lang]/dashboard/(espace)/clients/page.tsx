import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { CustomersView } from "./customers-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("dashboard");
  return { title: t("meta.customers") };
}

export default function CustomersPage({ searchParams }: PageProps<"/[lang]/dashboard/clients">) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <CustomersWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function CustomersWithParams({ searchParams }: { searchParams: PageProps<"/[lang]/dashboard/clients">["searchParams"] }) {
  const { vue } = await searchParams;
  return <CustomersView initialTab={vue === "relance" ? "at-risk" : "all"} />;
}
