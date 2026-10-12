import { ProgramView } from "./program-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Programme de fidélité" };

export default function ProgramPage() {
  return <ProgramView />;
}
