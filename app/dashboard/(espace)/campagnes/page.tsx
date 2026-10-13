import { CampaignsView } from "./campaigns-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Campagnes" };

export default function CampaignsPage() {
  return <CampaignsView />;
}
