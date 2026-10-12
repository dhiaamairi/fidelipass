import { DevicesView } from "./devices-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Appareils et boutiques" };

export default function DevicesPage() {
  return <DevicesView />;
}
