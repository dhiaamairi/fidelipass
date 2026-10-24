import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { OverviewView } from "./overview-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("dashboard");
  return { title: t("meta.title") };
}

export default function DashboardHomePage() {
  return <OverviewView />;
}
