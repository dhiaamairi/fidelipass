import { DashboardShell } from "./dashboard-shell";

// Rien à afficher avant d'avoir vérifié la session et chargé le commerce (dans le navigateur) :
// la navigation vers l'espace patron attend donc ce chargement, volontairement.
export const instant = false;

// Tout l'espace patron : session vérifiée, commerce chargé, navigation commune.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
