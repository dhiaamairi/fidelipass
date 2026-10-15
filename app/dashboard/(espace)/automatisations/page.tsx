import { AutomationsView } from "./automations-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Automatisations" };

export default function AutomationsPage() {
  return <AutomationsView />;
}
