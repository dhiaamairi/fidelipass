// Modèles de cartes prêts à l'emploi : le patron en choisit un, puis change ce qu'il veut. Les
// photos (bannière, logo) sont propres à chaque commerce : un modèle n'en fixe aucune.
import { DEFAULT_DESIGN, type CardDesign } from "./schema";

export type CardTemplate = { id: string; name: string; sector: string; design: CardDesign };

type Spec = {
  id: string;
  name: string;
  sector: string;
  colors: CardDesign["colors"];
  stamp: Partial<CardDesign["stamp"]> & Pick<CardDesign["stamp"], "shape" | "icon" | "fill" | "iconColor">;
  banner: Extract<CardDesign["banner"], { kind: "color" | "gradient" | "library" }>;
};

function template(spec: Spec): CardTemplate {
  return {
    id: spec.id,
    name: spec.name,
    sector: spec.sector,
    design: {
      ...DEFAULT_DESIGN,
      template: spec.id,
      colors: spec.colors,
      stamp: { ...DEFAULT_DESIGN.stamp, emptyColor: spec.colors.text, ...spec.stamp },
      banner: spec.banner,
    },
  };
}

// Les photos et tampons illustrés viennent de la bibliothèque (public/card-library).
export const CARD_TEMPLATES: CardTemplate[] = [
  template({
    id: "classique",
    name: "Classique",
    sector: "Tous commerces",
    colors: { background: "#1F3A5F", text: "#FFFFFF", label: "#C8D6E5" },
    stamp: { shape: "circle", icon: "check", fill: "#FFFFFF", iconColor: "#1F3A5F" },
    banner: { kind: "gradient", from: "#1F3A5F", to: "#2F5C93" },
  }),
  template({
    id: "barbier",
    name: "Barbier",
    sector: "Coiffure",
    colors: { background: "#111111", text: "#F5E6C8", label: "#C9A86A" },
    stamp: { shape: "rosette", icon: "scissors", fill: "#C9A86A", iconColor: "#111111", emptyColor: "#F5E6C8" },
    banner: { kind: "library", id: "barbier", dim: 0.45 },
  }),
  template({
    id: "cafe",
    name: "Café",
    sector: "Café, salon de thé",
    colors: { background: "#3E2723", text: "#FFF8E7", label: "#D7B899" },
    stamp: { shape: "circle", icon: "art:cafe", fill: "#FFF8E7", iconColor: "#3E2723", border: "#3E2723", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "cafe", dim: 0.3 },
  }),
  template({
    id: "boulangerie",
    name: "Boulangerie",
    sector: "Boulangerie, pâtisserie",
    colors: { background: "#F6EBDD", text: "#4A2F1B", label: "#A0703F" },
    stamp: { shape: "scallop", icon: "art:croissant", fill: "#FFF4E0", iconColor: "#4A2F1B", border: "#8D5524", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "boulangerie", dim: 0.25 },
  }),
  template({
    id: "sushi",
    name: "Sushi",
    sector: "Restaurant japonais",
    colors: { background: "#FFFFFF", text: "#1E63B6", label: "#1E63B6" },
    stamp: { shape: "circle", icon: "art:sushi", fill: "#FFFFFF", iconColor: "#1E63B6", border: "#4A1F1F", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "sushi", dim: 0.2 },
  }),
  template({
    id: "pizzeria",
    name: "Pizzeria",
    sector: "Pizzeria",
    colors: { background: "#B71C1C", text: "#FFFFFF", label: "#FFCDD2" },
    stamp: { shape: "circle", icon: "art:pizza", fill: "#FFFFFF", iconColor: "#B71C1C", border: "#7F0000", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "pizzeria", dim: 0.3 },
  }),
  template({
    id: "snack",
    name: "Snack",
    sector: "Burger, kebab, tacos",
    colors: { background: "#1B1B1B", text: "#FFD54F", label: "#FFB300" },
    stamp: { shape: "rounded", icon: "art:burger", fill: "#FFD54F", iconColor: "#1B1B1B", border: "#1B1B1B", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "snack", dim: 0.35 },
  }),
  template({
    id: "glacier",
    name: "Glacier",
    sector: "Glaces, desserts",
    colors: { background: "#FCE4EC", text: "#6A1B4D", label: "#AD1457" },
    stamp: { shape: "scallop", icon: "art:glace", fill: "#FFFFFF", iconColor: "#6A1B4D", border: "#F48FB1", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "glacier", dim: 0.15 },
  }),
  template({
    id: "beaute",
    name: "Institut de beauté",
    sector: "Beauté, esthétique",
    colors: { background: "#FFE4EC", text: "#7A1F45", label: "#C2185B" },
    stamp: { shape: "circle", icon: "art:soin", fill: "#FFFFFF", iconColor: "#7A1F45", border: "#E91E63", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "beaute", dim: 0.15 },
  }),
  template({
    id: "onglerie",
    name: "Onglerie",
    sector: "Ongles, manucure",
    colors: { background: "#2B1B2F", text: "#F8E1F4", label: "#D39BCB" },
    stamp: { shape: "rounded", icon: "art:vernis", fill: "#FFFFFF", iconColor: "#2B1B2F", border: "#D39BCB", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "onglerie", dim: 0.25 },
  }),
  template({
    id: "sport",
    name: "Salle de sport",
    sector: "Sport, fitness",
    colors: { background: "#0D0D0D", text: "#FFFFFF", label: "#9AE66E" },
    stamp: { shape: "hexagon", icon: "dumbbell", fill: "#9AE66E", iconColor: "#0D0D0D", empty: "solid", emptyColor: "#2A2A2A" },
    banner: { kind: "library", id: "sport", dim: 0.45 },
  }),
  template({
    id: "nuit",
    name: "Nuit étoilée",
    sector: "Service premium",
    colors: { background: "#000000", text: "#FFFFFF", label: "#BDBDBD" },
    stamp: { shape: "rounded", icon: "star", fill: "#E9DC7A", iconColor: "#000000", empty: "solid", emptyColor: "#5A5A5A" },
    banner: { kind: "color", color: "#000000" },
  }),
  template({
    id: "bar",
    name: "Bar à cocktails",
    sector: "Bar, lounge",
    colors: { background: "#140F1F", text: "#FFE9B8", label: "#F2B84B" },
    stamp: { shape: "circle", icon: "art:cocktail", fill: "#FFFFFF", iconColor: "#140F1F", border: "#F2B84B", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "bar", dim: 0.4 },
  }),
  template({
    id: "primeur",
    name: "Primeur",
    sector: "Fruits et légumes, épicerie",
    colors: { background: "#43A047", text: "#FFFFFF", label: "#E8F5E9" },
    stamp: { shape: "circle", icon: "leaf", fill: "#FFFFFF", iconColor: "#2E7D32" },
    banner: { kind: "library", id: "primeur", dim: 0.3 },
  }),
  template({
    id: "fleuriste",
    name: "Fleuriste",
    sector: "Fleurs, décoration",
    colors: { background: "#FFF5F5", text: "#8E2441", label: "#D45079" },
    stamp: { shape: "scallop", icon: "art:tulipe", fill: "#FFFFFF", iconColor: "#8E2441", border: "#D45079", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "fleuriste", dim: 0.15 },
  }),
  template({
    id: "lavage",
    name: "Lavage auto",
    sector: "Garage, lavage",
    colors: { background: "#0D47A1", text: "#FFFFFF", label: "#90CAF9" },
    stamp: { shape: "shield", icon: "car", fill: "#FFFFFF", iconColor: "#0D47A1", emptyColor: "#FFFFFF" },
    banner: { kind: "library", id: "lavage", dim: 0.35 },
  }),
  template({
    id: "animalerie",
    name: "Animalerie",
    sector: "Animaux, toilettage",
    colors: { background: "#FFF3E0", text: "#5D4037", label: "#FB8C00" },
    stamp: { shape: "circle", icon: "art:patte", fill: "#FFFFFF", iconColor: "#5D4037", border: "#FB8C00", empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" },
    banner: { kind: "library", id: "animalerie", dim: 0.2 },
  }),
];

// Appliquer un modèle garde ce qui appartient au commerce : photos, logo, textes.
export function applyTemplate(current: CardDesign, chosen: CardTemplate): CardDesign {
  const keepImage = current.banner.kind === "image" ? current.banner : null;
  return {
    ...chosen.design,
    banner: keepImage ?? chosen.design.banner,
    logo: current.logo,
    balanceLabel: current.balanceLabel,
    fields: current.fields,
    rulesText: current.rulesText,
  };
}
