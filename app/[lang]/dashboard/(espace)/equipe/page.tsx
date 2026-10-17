import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { TeamView } from "./team-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("dashboard");
  return { title: t("meta.team") };
}

export default function TeamPage() {
  return <TeamView />;
}
