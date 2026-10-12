// Bibliothèque d'images livrées avec FidéliPass (générées pour le produit, dans public/card-library) :
// tampons illustrés en couleur, et photos de bannière par métier. Chaque tampon existe en deux
// versions : en couleur (case remplie) et en gris (case encore vide).

export const STAMP_ART = {
  sushi: { label: "Sushi", keywords: "japonais poisson" },
  pizza: { label: "Pizza", keywords: "pizzeria italien" },
  burger: { label: "Burger", keywords: "snack fast-food" },
  kebab: { label: "Kebab", keywords: "snack sandwich tacos" },
  frites: { label: "Frites", keywords: "snack friterie" },
  croissant: { label: "Croissant", keywords: "boulangerie viennoiserie" },
  baguette: { label: "Baguette", keywords: "boulangerie pain" },
  macaron: { label: "Macarons", keywords: "pâtisserie" },
  donut: { label: "Donut", keywords: "beignet douceur" },
  glace: { label: "Glace", keywords: "glacier dessert" },
  cafe: { label: "Cappuccino", keywords: "café bar" },
  "bubble-tea": { label: "Bubble tea", keywords: "boisson thé" },
  cocktail: { label: "Cocktail", keywords: "bar boisson" },
  barbier: { label: "Ciseaux et peigne", keywords: "barbier coiffeur" },
  vernis: { label: "Vernis", keywords: "onglerie manucure" },
  soin: { label: "Soins", keywords: "beauté esthétique crème" },
  tulipe: { label: "Tulipe", keywords: "fleuriste fleur" },
  haltere: { label: "Haltère", keywords: "sport fitness salle" },
  patte: { label: "Patte", keywords: "animalerie toilettage" },
  cadeau: { label: "Cadeau", keywords: "récompense offert" },
} as const;

export type StampArtId = keyof typeof STAMP_ART;
export type StampArtValue = `art:${StampArtId}`;
export const STAMP_ART_VALUES = Object.keys(STAMP_ART).map((id) => `art:${id}`) as [StampArtValue, ...StampArtValue[]];

export function isArt(value: string): value is StampArtValue {
  return value.startsWith("art:") && Object.hasOwn(STAMP_ART, value.slice(4));
}

// Chemin public (servi tel quel par Next.js depuis public/).
export function stampArtPath(id: StampArtId, variant: "color" | "empty"): string {
  return `/card-library/stamps/${id}${variant === "empty" ? "-vide" : ""}.png`;
}

export const BANNER_LIBRARY = {
  boutique: { label: "Boutique" },
  barbier: { label: "Barbier" },
  cafe: { label: "Café" },
  boulangerie: { label: "Boulangerie" },
  sushi: { label: "Sushi" },
  pizzeria: { label: "Pizzeria" },
  snack: { label: "Snack" },
  glacier: { label: "Glacier" },
  beaute: { label: "Beauté" },
  onglerie: { label: "Onglerie" },
  sport: { label: "Sport" },
  bar: { label: "Bar de nuit" },
  primeur: { label: "Primeur" },
  lavage: { label: "Lavage auto" },
  animalerie: { label: "Animalerie" },
  fleuriste: { label: "Fleuriste" },
} as const;

export type BannerLibraryId = keyof typeof BANNER_LIBRARY;
export const BANNER_LIBRARY_IDS = Object.keys(BANNER_LIBRARY) as [BannerLibraryId, ...BannerLibraryId[]];

export function bannerLibraryPath(id: BannerLibraryId): string {
  return `/card-library/banners/${id}.jpg`;
}
