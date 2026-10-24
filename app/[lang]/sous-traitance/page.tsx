import { LegalDocument, legalMetadata } from "@/components/legal/legal-document";

// Accord de sous-traitance (RGPD, art. 28) entre le commerçant et l'éditeur.
export const generateMetadata = () => legalMetadata("dpa");

export default function DataProcessingPage() {
  return <LegalDocument doc="dpa" />;
}
