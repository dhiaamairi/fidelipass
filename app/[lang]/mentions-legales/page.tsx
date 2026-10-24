import { LegalDocument, legalMetadata } from "@/components/legal/legal-document";

// Mentions légales (LCEN, art. 6) : éditeur, directeur de la publication, hébergeurs.
export const generateMetadata = () => legalMetadata("notice");

export default function LegalNoticePage() {
  return <LegalDocument doc="notice" />;
}
