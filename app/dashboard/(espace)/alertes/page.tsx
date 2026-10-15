import { AlertsView } from "./alerts-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Alertes" };

export default function AlertsPage() {
  return <AlertsView />;
}
