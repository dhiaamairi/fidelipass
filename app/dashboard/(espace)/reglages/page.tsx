import { SettingsView } from "./settings-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Réglages" };

export default function SettingsPage() {
  return <SettingsView />;
}
