// Identité de l'éditeur de FidéliPass : mentions légales, conditions générales, confidentialité
// et accord de sous-traitance. Informations publiques (aucun secret) ; null = pas encore fournie,
// les pages affichent alors « à compléter ».
export const LEGAL_FIELDS = ["name", "form", "registration", "vat", "address", "phone", "email", "publisher"] as const;
export type LegalField = (typeof LEGAL_FIELDS)[number];

export const LEGAL_ENTITY: Record<LegalField, string | null> = {
  name: null, // raison sociale, ou prénom et nom de l'entrepreneur individuel
  form: null, // « SAS au capital de 1 000 € », « Entrepreneur individuel (micro-entreprise) »
  registration: null, // « RCS Paris 123 456 789 », ou « SIREN 123 456 789 » (micro-entreprise)
  vat: null, // « FR12 123456789 », ou « TVA non applicable, art. 293 B du CGI »
  address: null, // siège (ou domiciliation)
  phone: null,
  email: null, // contact, réclamations et demandes RGPD
  publisher: null, // directeur de la publication
};

// Version des conditions générales et de l'accord de sous-traitance : enregistrée avec
// l'acceptation du commerçant (merchants.terms_version). À changer à chaque modification.
export const TERMS_VERSION = "2026-10-24";
