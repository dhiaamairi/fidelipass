import { LegalDocument, legalMetadata } from "@/components/legal/legal-document";

// Conditions générales d'utilisation et de vente : commerçants (contrat B2B) et clients des commerces.
export const generateMetadata = () => legalMetadata("terms");

export default function TermsPage() {
  return <LegalDocument doc="terms" />;
}
