import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { CustomerDetailView } from "./customer-detail-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("dashboard");
  return { title: t("meta.customer") };
}

export default function CustomerDetailPage({ params }: PageProps<"/[lang]/dashboard/clients/[id]">) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <CustomerWithId params={params} />
    </Suspense>
  );
}

async function CustomerWithId({ params }: { params: PageProps<"/[lang]/dashboard/clients/[id]">["params"] }) {
  const { id } = await params;
  return <CustomerDetailView id={id} />;
}
