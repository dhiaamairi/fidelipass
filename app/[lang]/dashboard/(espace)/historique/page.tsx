import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { HistoryView } from "./history-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("dashboard");
  return { title: t("meta.history") };
}

export default function HistoryPage() {
  return <HistoryView />;
}
