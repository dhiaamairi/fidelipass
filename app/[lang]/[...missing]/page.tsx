import { notFound } from "next/navigation";

// Toute adresse sans page : la page introuvable traduite (app/[lang]/not-found.tsx), dans la
// mise en page de la langue, plutôt que la page 404 par défaut de Next. Rien d'instantané à
// valider : la page ne fait que répondre 404.
export const instant = false;

export default function MissingPage() {
  notFound();
}
