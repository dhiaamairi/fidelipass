import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { CustomersView } from "./customers-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Clients" };

export default function CustomersPage({ searchParams }: PageProps<"/dashboard/clients">) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <CustomersWithParams searchParams={searchParams} />
    </Suspense>
  );
}

async function CustomersWithParams({ searchParams }: { searchParams: PageProps<"/dashboard/clients">["searchParams"] }) {
  const { vue } = await searchParams;
  return <CustomersView initialTab={vue === "relance" ? "at-risk" : "all"} />;
}
