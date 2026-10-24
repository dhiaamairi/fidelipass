// Documents légaux de FidéliPass et leur adresse (pages app/[lang]/<adresse>, textes dans
// messages/<langue>/legal.json). Ces adresses sont réservées : aucun commerce ne peut les prendre.
export const LEGAL_DOCS = {
  notice: "/mentions-legales",
  terms: "/conditions",
  privacy: "/confidentialite",
  dpa: "/sous-traitance",
} as const;
export type LegalDoc = keyof typeof LEGAL_DOCS;
