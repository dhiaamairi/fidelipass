import { OverviewView } from "./overview-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Tableau de bord" };

export default function DashboardHomePage() {
  return <OverviewView />;
}
