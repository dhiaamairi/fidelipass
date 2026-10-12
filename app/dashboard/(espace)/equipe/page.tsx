import { TeamView } from "./team-view";

// Affichée une fois le commerce chargé par le cadre du tableau de bord (voir layout.tsx).
export const instant = false;
export const metadata = { title: "Équipe" };

export default function TeamPage() {
  return <TeamView />;
}
