import { LegalDocument, legalMetadata } from "@/components/legal/legal-document";

// Politique de confidentialité : clients des commerces, commerçants, sous-traitants, cookies.
export const generateMetadata = () => legalMetadata("privacy");

export default function PrivacyPage() {
  return <LegalDocument doc="privacy" />;
}
