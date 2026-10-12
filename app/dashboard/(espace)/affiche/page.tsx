import { PosterView } from "./poster-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Affiche QR" };

export default function PosterPage() {
  return <PosterView />;
}
