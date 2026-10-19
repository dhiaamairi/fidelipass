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
  tacos: { label: "Tacos", keywords: "mexicain street food" },
  poulet: { label: "Poulet frit", keywords: "fried chicken snack" },
  ramen: { label: "Ramen", keywords: "japonais nouilles bol" },
  poke: { label: "Poké bowl", keywords: "healthy hawaïen saumon" },
  crepe: { label: "Crêpe", keywords: "crêperie bretonne" },
  gaufre: { label: "Gaufre", keywords: "dessert goûter" },
  cupcake: { label: "Cupcake", keywords: "pâtisserie gâteau" },
  gateau: { label: "Part de gâteau", keywords: "pâtisserie anniversaire" },
  cookie: { label: "Cookie", keywords: "biscuit goûter" },
  chocolat: { label: "Chocolat", keywords: "chocolaterie confiserie" },
  the: { label: "Thé", keywords: "salon de thé tasse" },
  jus: { label: "Jus d'orange", keywords: "bar à jus smoothie fruit" },
  biere: { label: "Bière", keywords: "bar brasserie pinte" },
  vin: { label: "Vin", keywords: "cave bar à vin raisin" },
  hotdog: { label: "Hot-dog", keywords: "snack street food" },
  fromage: { label: "Fromage", keywords: "fromagerie crémerie" },
  viande: { label: "Viande", keywords: "boucherie steak" },
  poisson: { label: "Poisson", keywords: "poissonnerie marée" },
  rasoir: { label: "Rasoir", keywords: "barbier rasage barbe" },
  rouge: { label: "Rouge à lèvres", keywords: "maquillage beauté" },
  "seche-cheveux": { label: "Sèche-cheveux", keywords: "coiffure brushing" },
  lotus: { label: "Lotus", keywords: "yoga spa zen massage" },
  livre: { label: "Livres", keywords: "librairie lecture" },
  lunettes: { label: "Lunettes", keywords: "opticien vue" },
  dent: { label: "Dent", keywords: "dentiste sourire" },
  voiture: { label: "Voiture", keywords: "garage auto lavage" },
  etoile: { label: "Étoile", keywords: "récompense favori" },
  couronne: { label: "Couronne", keywords: "vip roi récompense" },
  diamant: { label: "Diamant", keywords: "bijouterie luxe" },
  coeur: { label: "Cœur", keywords: "amour fidélité" },
  moustache: { label: "Moustache", keywords: "barbier barbe rétro" },
  blaireau: { label: "Blaireau", keywords: "barbier rasage mousse" },
  tondeuse: { label: "Tondeuse", keywords: "barbier coupe dégradé" },
  enseigne: { label: "Enseigne de barbier", keywords: "barbier coiffeur salon" },
  gobelet: { label: "Café à emporter", keywords: "coffee shop gobelet" },
  grains: { label: "Grains de café", keywords: "torréfacteur café" },
  sandwich: { label: "Panini", keywords: "snack sandwich croque" },
  wrap: { label: "Wrap", keywords: "snack tortilla poulet" },
  nuggets: { label: "Nuggets", keywords: "poulet snack fast-food" },
  canette: { label: "Canette", keywords: "soda boisson snack" },
  smoothie: { label: "Smoothie", keywords: "bar à jus milkshake fruit" },
  pain: { label: "Pain de campagne", keywords: "boulangerie miche" },
  bouquet: { label: "Bouquet", keywords: "fleuriste fleurs" },
  plante: { label: "Plante", keywords: "fleuriste jardinerie déco" },
  parfum: { label: "Parfum", keywords: "parfumerie beauté senteur" },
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

// `group` : photo d'un métier, ou texture neutre qui va à tous les commerces.
export const BANNER_LIBRARY = {
  boutique: { label: "Boutique", group: "trade" },
  barbier: { label: "Barbier", group: "trade" },
  coiffure: { label: "Salon de coiffure", group: "trade" },
  cafe: { label: "Café", group: "trade" },
  boulangerie: { label: "Boulangerie", group: "trade" },
  patisserie: { label: "Pâtisserie", group: "trade" },
  chocolaterie: { label: "Chocolaterie", group: "trade" },
  creperie: { label: "Crêperie", group: "trade" },
  glacier: { label: "Glacier", group: "trade" },
  sushi: { label: "Sushi", group: "trade" },
  pizzeria: { label: "Pizzeria", group: "trade" },
  snack: { label: "Snack", group: "trade" },
  streetfood: { label: "Street food", group: "trade" },
  healthy: { label: "Healthy", group: "trade" },
  boucherie: { label: "Boucherie", group: "trade" },
  poissonnerie: { label: "Poissonnerie", group: "trade" },
  fromagerie: { label: "Fromagerie", group: "trade" },
  primeur: { label: "Primeur", group: "trade" },
  cave: { label: "Cave à vin", group: "trade" },
  bar: { label: "Bar de nuit", group: "trade" },
  beaute: { label: "Beauté", group: "trade" },
  onglerie: { label: "Onglerie", group: "trade" },
  spa: { label: "Spa", group: "trade" },
  sport: { label: "Sport", group: "trade" },
  librairie: { label: "Librairie", group: "trade" },
  fleuriste: { label: "Fleuriste", group: "trade" },
  pressing: { label: "Pressing", group: "trade" },
  garage: { label: "Garage", group: "trade" },
  lavage: { label: "Lavage auto", group: "trade" },
  animalerie: { label: "Animalerie", group: "trade" },
  marbre: { label: "Marbre", group: "texture" },
  bois: { label: "Bois clair", group: "texture" },
  kraft: { label: "Papier kraft", group: "texture" },
  terrazzo: { label: "Terrazzo", group: "texture" },
  aquarelle: { label: "Aquarelle", group: "texture" },
  tropical: { label: "Feuillage", group: "texture" },
  neon: { label: "Néon", group: "texture" },
  confettis: { label: "Confettis", group: "texture" },
} as const satisfies Record<string, { label: string; group: "trade" | "texture" }>;

export type BannerLibraryId = keyof typeof BANNER_LIBRARY;
export const BANNER_LIBRARY_IDS = Object.keys(BANNER_LIBRARY) as [BannerLibraryId, ...BannerLibraryId[]];

export function bannerLibraryPath(id: BannerLibraryId): string {
  return `/card-library/banners/${id}.jpg`;
}

// Décors du bandeau : images détourées (PNG transparent, 1125 × 369), posées sur la couleur, le
// dégradé, le motif ou la photo du bandeau, derrière les tampons. `group` : illustrations semées
// sur tout le bandeau, ou photos de produits posées sur son bord bas (comme une vitrine).
export const BANNER_DECORS = {
  cafe: { label: "Grains de café", group: "illustration" },
  barbier: { label: "Outils de barbier", group: "illustration" },
  snack: { label: "Snack", group: "illustration" },
  boulangerie: { label: "Boulangerie", group: "illustration" },
  douceurs: { label: "Douceurs", group: "illustration" },
  agrumes: { label: "Agrumes", group: "illustration" },
  fleurs: { label: "Fleurs", group: "illustration" },
  feuillage: { label: "Feuillage tropical", group: "illustration" },
  fete: { label: "Fête", group: "illustration" },
  "photo-sushi": { label: "Plateau de sushis", group: "photo" },
  "photo-epicerie": { label: "Épicerie", group: "photo" },
  "photo-burger": { label: "Burger et frites", group: "photo" },
  "photo-pizza": { label: "Pizza", group: "photo" },
  "photo-cafe": { label: "Café et viennoiseries", group: "photo" },
  "photo-boulangerie": { label: "Pains", group: "photo" },
  "photo-patisserie": { label: "Pâtisseries", group: "photo" },
  "photo-barbier": { label: "Barbier", group: "photo" },
  "photo-beaute": { label: "Cosmétiques", group: "photo" },
  "photo-fleurs": { label: "Bouquets", group: "photo" },
  "photo-streetfood": { label: "Street food", group: "photo" },
  "photo-jus": { label: "Jus frais", group: "photo" },
} as const satisfies Record<string, { label: string; group: "illustration" | "photo" }>;

export type BannerDecorId = keyof typeof BANNER_DECORS;
export const BANNER_DECOR_IDS = Object.keys(BANNER_DECORS) as [BannerDecorId, ...BannerDecorId[]];

export function bannerDecorPath(id: BannerDecorId): string {
  return `/card-library/decors/${id}.png`;
}
