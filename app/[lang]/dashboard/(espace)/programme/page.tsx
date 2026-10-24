import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ProgramView } from "./program-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("dashboard");
  return { title: t("meta.program") };
}

export default function ProgramPage() {
  return <ProgramView />;
}
