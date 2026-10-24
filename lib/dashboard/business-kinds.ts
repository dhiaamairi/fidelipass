// Types de commerce proposés à la création du compte : chacun pré-remplit la récompense et le nombre
// de tampons (textes dans messages/<langue>/dashboard.json, create.kinds.<id>) et donne à la carte
// le modèle de son métier. Le patron peut tout changer ensuite dans « Programme ». (Pas d'identifiant
// « other » : dans les fichiers de textes, un objet avec cette clé est lu comme des formes plurielles.)
import type { CardDesign } from "@/lib/card-design/schema";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";

export const BUSINESS_KINDS = [
  { id: "barber", template: "barbier", goal: 10 },
  { id: "hair", template: "coiffure", goal: 10 },
  { id: "beauty", template: "beaute", goal: 8 },
  { id: "cafe", template: "cafe", goal: 10 },
  { id: "bakery", template: "boulangerie", goal: 10 },
  { id: "snack", template: "snack", goal: 10 },
  { id: "pizzeria", template: "pizzeria", goal: 10 },
  { id: "restaurant", template: "ivoire", goal: 10 },
  { id: "shop", template: "etiquette", goal: 10 },
  { id: "generic", template: null, goal: 10 },
] as const;

export type BusinessKind = (typeof BUSINESS_KINDS)[number]["id"];
export const BUSINESS_KIND_IDS = BUSINESS_KINDS.map((k) => k.id) as [BusinessKind, ...BusinessKind[]];

export function businessKind(id: BusinessKind) {
  return BUSINESS_KINDS.find((k) => k.id === id) ?? BUSINESS_KINDS[BUSINESS_KINDS.length - 1]!;
}

// Design de départ de la carte : le modèle du métier ; null sans modèle (design par défaut).
export function kindDesign(id: BusinessKind | undefined): CardDesign | null {
  const template = id ? businessKind(id).template : null;
  return CARD_TEMPLATES.find((t) => t.id === template)?.design ?? null;
}
