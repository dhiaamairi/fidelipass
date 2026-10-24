import { AdminView } from "./admin-view";

// Tout se charge dans le navigateur après vérification de la session (voir layout.tsx).
export const instant = false;

export default function AdminPage() {
  return <AdminView />;
}
