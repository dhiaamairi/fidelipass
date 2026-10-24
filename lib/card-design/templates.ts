// Modèles de cartes prêts à l'emploi : le patron en choisit un, puis change ce qu'il veut. Les
// photos (bannière, logo) sont propres à chaque commerce : un modèle n'en fixe aucune.
import type { StampArtValue } from "./library";
import { DEFAULT_DESIGN, type CardDesign } from "./schema";
import type { ShapeId } from "./shapes";

export const TEMPLATE_GROUPS = [
  { id: "pro", label: "Pro et sobre" },
  { id: "food", label: "Restauration" },
  { id: "sweet", label: "Douceurs" },
  { id: "drinks", label: "Cafés et bars" },
  { id: "beauty", label: "Beauté" },
  { id: "shops", label: "Commerces" },
  { id: "services", label: "Services" },
  { id: "styles", label: "Styles" },
] as const;
export type TemplateGroup = (typeof TEMPLATE_GROUPS)[number]["id"];

export type CardTemplate = { id: string; name: string; sector: string; group: TemplateGroup; design: CardDesign };

type Spec = {
  id: string;
  name: string;
  sector: string;
  group: TemplateGroup;
  colors: CardDesign["colors"];
  stamp: Partial<CardDesign["stamp"]> & Pick<CardDesign["stamp"], "shape" | "icon" | "fill" | "iconColor">;
  banner: Exclude<CardDesign["banner"], { kind: "image" }>;
  decor?: CardDesign["decor"]; // décor détouré posé sur le bandeau
};

function template(spec: Spec): CardTemplate {
  return {
    id: spec.id,
    name: spec.name,
    sector: spec.sector,
    group: spec.group,
    design: {
      ...DEFAULT_DESIGN,
      template: spec.id,
      colors: spec.colors,
      stamp: { ...DEFAULT_DESIGN.stamp, emptyColor: spec.colors.text, ...spec.stamp },
      banner: spec.banner,
      decor: spec.decor ?? null,
    },
  };
}

// Tampon illustré sur une case claire bordée, cases vides en transparence, cadeau au bout.
function illustrated(icon: StampArtValue, iconColor: string, border: string, shape: ShapeId = "circle", fill = "#FFFFFF"): Spec["stamp"] {
  return { shape, icon, fill, iconColor, border, empty: "faded", emptyColor: "#FFFFFF", emptyIcon: true, rewardIcon: "art:cadeau" };
}

const photo = (id: Extract<CardDesign["banner"], { kind: "library" }>["id"], dim: number): Spec["banner"] => ({ kind: "library", id, dim });
const decor = (id: NonNullable<CardDesign["decor"]>["id"], opacity: number): CardDesign["decor"] => ({ id, opacity });

// Silhouette de métier (tasse, ciseaux…) : la forme parle d'elle-même, sans icône dedans.
function silhouette(shape: ShapeId, fill: string, iconColor: string, emptyColor: string, rewardIcon: Spec["stamp"]["rewardIcon"] = "gift"): Spec["stamp"] {
  return { shape, icon: "none", fill, iconColor, empty: "outline", emptyColor, rewardIcon };
}

// Icône au trait fin, cases vides en contour : la base des modèles « Pro et sobre ».
function pro(icon: Spec["stamp"]["icon"], fill: string, iconColor: string, emptyColor: string, shape: ShapeId = "circle", empty: Spec["stamp"]["empty"] = "outline"): Spec["stamp"] {
  return { shape, icon, fill, iconColor, empty, emptyColor, iconWeight: "thin", rewardIcon: "gift" };
}

// Les photos et tampons illustrés viennent de la bibliothèque (public/card-library).
export const CARD_TEMPLATES: CardTemplate[] = [
  // --- Pro et sobre
  template({ id: "corporate", name: "Corporate", sector: "Bleu institutionnel", group: "pro", colors: { background: "#0F2747", text: "#FFFFFF", label: "#9DB4D3" }, stamp: pro("check", "#FFFFFF", "#0F2747", "#FFFFFF"), banner: { kind: "gradient", from: "#0F2747", to: "#1D4370", angle: 120 } }),
  template({ id: "graphite", name: "Graphite", sector: "Gris anthracite", group: "pro", colors: { background: "#2B2D31", text: "#F2F2F2", label: "#A1A1AA" }, stamp: pro("badge-check", "#F2F2F2", "#2B2D31", "#71717A", "squircle"), banner: { kind: "pattern", pattern: "grid", background: "#2B2D31", color: "#F2F2F2", strength: 0.1 } }),
  template({ id: "ivoire", name: "Ivoire", sector: "Clair et raffiné", group: "pro", colors: { background: "#FAF7F2", text: "#1F1F1F", label: "#75664F" }, stamp: pro("star", "#1F1F1F", "#FAF7F2", "#75664F", "circle", "dashed"), banner: { kind: "color", color: "#F0EBE3" } }),
  template({ id: "marine-or", name: "Marine et or", sector: "Élégant", group: "pro", colors: { background: "#0B1F3A", text: "#F4EBD0", label: "#C9A86A" }, stamp: pro("crown", "#C9A86A", "#0B1F3A", "#C9A86A", "rosette"), banner: { kind: "gradient", from: "#0B1F3A", to: "#163560", angle: 135 } }),
  template({ id: "sauge", name: "Sauge", sector: "Doux et naturel", group: "pro", colors: { background: "#E8EFE6", text: "#22352B", label: "#4A6455" }, stamp: pro("leaf", "#4F6B5A", "#FFFFFF", "#22352B", "rounded", "faded"), banner: { kind: "color", color: "#D5E2D1" } }),
  template({ id: "bordeaux-pro", name: "Bordeaux", sector: "Chic et chaleureux", group: "pro", colors: { background: "#5A1426", text: "#FFF3F3", label: "#E6AFBA" }, stamp: pro("gem", "#FFF3F3", "#5A1426", "#FFF3F3"), banner: { kind: "gradient", from: "#5A1426", to: "#7D2238", angle: 135 } }),
  template({ id: "cabinet", name: "Cabinet", sector: "Santé, professions libérales", group: "pro", colors: { background: "#FFFFFF", text: "#0F3D57", label: "#4F7A94" }, stamp: pro("heart-pulse", "#0F3D57", "#FFFFFF", "#4F7A94", "circle", "dashed"), banner: { kind: "pattern", pattern: "crosses", background: "#EEF5F9", color: "#0F3D57", strength: 0.12 } }),
  template({ id: "atelier", name: "Atelier", sector: "Artisans, réparation", group: "pro", colors: { background: "#2E2A26", text: "#EFE7DC", label: "#B8A48C" }, stamp: pro("wrench", "#EFE7DC", "#2E2A26", "#B8A48C", "circle", "dashed"), banner: { kind: "library", id: "bois", dim: 0.55 } }),
  template({ id: "studio", name: "Studio", sector: "Beauté, mode", group: "pro", colors: { background: "#F6F0EE", text: "#2D2424", label: "#866860" }, stamp: pro("sparkle", "#2D2424", "#F6F0EE", "#866860"), banner: { kind: "library", id: "marbre", dim: 0.05 } }),
  template({ id: "signature", name: "Signature", sector: "Noir intense", group: "pro", colors: { background: "#0E0E10", text: "#FFFFFF", label: "#B3B3B3" }, stamp: pro("crown", "#FFFFFF", "#0E0E10", "#4A4A4F", "squircle"), banner: { kind: "color", color: "#0E0E10" } }),

  // --- Restauration
  template({ id: "sushi", name: "Sushi", sector: "Restaurant japonais", group: "food", colors: { background: "#FFFFFF", text: "#1E63B6", label: "#1E63B6" }, stamp: illustrated("art:sushi", "#1E63B6", "#4A1F1F"), banner: photo("sushi", 0.2) }),
  template({ id: "ramen", name: "Ramen", sector: "Cuisine asiatique", group: "food", colors: { background: "#1A1A2E", text: "#F8F1E5", label: "#F07A8C" }, stamp: illustrated("art:ramen", "#1A1A2E", "#E94560", "circle", "#F8F1E5"), banner: { kind: "pattern", pattern: "waves", background: "#1A1A2E", color: "#E94560", strength: 0.35 } }),
  template({ id: "pizzeria", name: "Pizzeria", sector: "Pizzeria", group: "food", colors: { background: "#B71C1C", text: "#FFFFFF", label: "#FFCDD2" }, stamp: illustrated("art:pizza", "#B71C1C", "#7F0000"), banner: photo("pizzeria", 0.3) }),
  template({ id: "snack", name: "Snack", sector: "Burger, kebab", group: "food", colors: { background: "#1B1B1B", text: "#FFD54F", label: "#FFB300" }, stamp: illustrated("art:burger", "#1B1B1B", "#1B1B1B", "rounded", "#FFD54F"), banner: photo("snack", 0.35) }),
  template({ id: "tacos", name: "Tacos", sector: "Street food mexicaine", group: "food", colors: { background: "#0E3B2E", text: "#FFF3D6", label: "#F4B942" }, stamp: illustrated("art:tacos", "#0E3B2E", "#F4B942", "circle", "#FFF3D6"), banner: photo("streetfood", 0.35) }),
  template({ id: "poulet", name: "Poulet frit", sector: "Fried chicken, snack", group: "food", colors: { background: "#B3261E", text: "#FFFFFF", label: "#FFE0B2" }, stamp: illustrated("art:poulet", "#B3261E", "#7F0000", "squircle"), banner: photo("snack", 0.4) }),
  template({ id: "poke", name: "Poké et healthy", sector: "Bowls, salades", group: "food", colors: { background: "#E8F5E9", text: "#1B5E20", label: "#2E7D32" }, stamp: illustrated("art:poke", "#1B5E20", "#66BB6A", "squircle"), banner: photo("healthy", 0.15) }),
  template({ id: "pizza-vichy", name: "Nappe à carreaux", sector: "Pizzeria, trattoria", group: "food", colors: { background: "#FFF8F0", text: "#7F1D1D", label: "#B91C1C" }, stamp: { ...silhouette("pizza", "#E4572E", "#FFF8F0", "#7F1D1D"), empty: "dashed" }, banner: { kind: "pattern", pattern: "tartan", background: "#FFF8F0", color: "#D62828", strength: 0.35 } }),
  template({ id: "snack-pop", name: "Snack pop", sector: "Burger, frites", group: "food", colors: { background: "#FFC93C", text: "#2B1D00", label: "#6B4E00" }, stamp: { ...illustrated("art:frites", "#2B1D00", "#2B1D00"), border: null, effect: "sticker", emptyColor: "#2B1D00" }, banner: { kind: "color", color: "#FFB703" }, decor: decor("snack", 0.9) }),
  template({ id: "wrap-street", name: "Street wrap", sector: "Wraps, sandwichs", group: "food", colors: { background: "#14213D", text: "#FFFFFF", label: "#FCA311" }, stamp: { ...illustrated("art:wrap", "#14213D", "#FCA311"), border: null, effect: "sticker" }, banner: { kind: "gradient", from: "#2A4A8A", to: "#14213D", angle: 135, style: "radial" }, decor: decor("snack", 0.3) }),
  template({ id: "agrumes", name: "Agrumes", sector: "Jus, healthy", group: "food", colors: { background: "#FFFBEB", text: "#713F12", label: "#B45309" }, stamp: { ...illustrated("art:jus", "#713F12", "#F59E0B"), border: null, effect: "sticker", emptyColor: "#713F12" }, banner: { kind: "color", color: "#FEF3C7" }, decor: decor("agrumes", 0.9) }),

  // --- Douceurs
  template({ id: "boulangerie", name: "Boulangerie", sector: "Boulangerie, viennoiserie", group: "sweet", colors: { background: "#F6EBDD", text: "#4A2F1B", label: "#8D5524" }, stamp: illustrated("art:croissant", "#4A2F1B", "#8D5524", "scallop", "#FFF4E0"), banner: photo("boulangerie", 0.25) }),
  template({ id: "patisserie", name: "Pâtisserie", sector: "Pâtisserie fine", group: "sweet", colors: { background: "#FFF0F3", text: "#7B2D43", label: "#A8435F" }, stamp: illustrated("art:gateau", "#7B2D43", "#E8A0B4", "scallop"), banner: photo("patisserie", 0.15) }),
  template({ id: "chocolaterie", name: "Chocolaterie", sector: "Chocolats, confiserie", group: "sweet", colors: { background: "#2D1B12", text: "#F3E3C3", label: "#C89B6D" }, stamp: illustrated("art:chocolat", "#2D1B12", "#C89B6D", "rounded", "#F3E3C3"), banner: photo("chocolaterie", 0.3) }),
  template({ id: "creperie", name: "Crêperie", sector: "Crêpes, galettes", group: "sweet", colors: { background: "#FFF8E1", text: "#4E342E", label: "#8D5A00" }, stamp: illustrated("art:crepe", "#4E342E", "#FFB300"), banner: photo("creperie", 0.2) }),
  template({ id: "glacier", name: "Glacier", sector: "Glaces, desserts", group: "sweet", colors: { background: "#FCE4EC", text: "#6A1B4D", label: "#AD1457" }, stamp: illustrated("art:glace", "#6A1B4D", "#F48FB1", "scallop"), banner: photo("glacier", 0.15) }),
  template({ id: "gouter", name: "Goûter", sector: "Cookies, biscuits", group: "sweet", colors: { background: "#FDF0D5", text: "#5C3D2E", label: "#A4161A" }, stamp: illustrated("art:cookie", "#5C3D2E", "#C1121F", "blob"), banner: { kind: "pattern", pattern: "dots", background: "#F7D9A8", color: "#5C3D2E", strength: 0.25 } }),
  template({ id: "cupcakes", name: "Cupcakes", sector: "Gâteaux, anniversaires", group: "sweet", colors: { background: "#FFE3EC", text: "#6B2147", label: "#B02A62" }, stamp: illustrated("art:cupcake", "#6B2147", "#F48FB1", "cloud"), banner: { kind: "pattern", pattern: "hearts", background: "#FFC2D6", color: "#FFFFFF", strength: 0.7 } }),
  template({ id: "fournil", name: "Fournil", sector: "Boulangerie artisanale", group: "sweet", colors: { background: "#FBF3E4", text: "#4A2F1B", label: "#8D5524" }, stamp: { ...illustrated("art:pain", "#4A2F1B", "#8D5524"), border: null, effect: "sticker", emptyColor: "#4A2F1B" }, banner: { kind: "color", color: "#F3E2C4" }, decor: decor("boulangerie", 0.9) }),
  template({ id: "cornet", name: "Cornet", sector: "Glacier, desserts", group: "sweet", colors: { background: "#E6F7F1", text: "#134E4A", label: "#0F766E" }, stamp: { ...silhouette("cone", "#F06292", "#FFFFFF", "#134E4A", "ice-cream-cone"), empty: "dashed" }, banner: { kind: "pattern", pattern: "dots", background: "#C7EFE3", color: "#F06292", strength: 0.3 }, decor: decor("douceurs", 0.55) }),
  template({ id: "bonbons", name: "Bonbons", sector: "Confiserie, goûter", group: "sweet", colors: { background: "#FFF0F6", text: "#6B2147", label: "#B02A62" }, stamp: { shape: "daisy", icon: "candy", fill: "#F06292", iconColor: "#FFFFFF", empty: "faded", emptyColor: "#6B2147", rewardIcon: "gift", effect: "shadow" }, banner: { kind: "gradient", from: "#FFD6E8", via: "#FFF0F6", to: "#D6EDFF", angle: 90 }, decor: decor("douceurs", 0.9) }),

  // --- Cafés et bars
  template({ id: "cafe", name: "Café", sector: "Coffee shop", group: "drinks", colors: { background: "#3E2723", text: "#FFF8E7", label: "#D7B899" }, stamp: illustrated("art:cafe", "#3E2723", "#3E2723", "circle", "#FFF8E7"), banner: photo("cafe", 0.3) }),
  template({ id: "salon-the", name: "Salon de thé", sector: "Thés, infusions", group: "drinks", colors: { background: "#EAF4EE", text: "#1F4D3A", label: "#3D7559" }, stamp: illustrated("art:the", "#1F4D3A", "#4E8C6E", "arch"), banner: { kind: "pattern", pattern: "crosses", background: "#D8EDE1", color: "#1F4D3A", strength: 0.2 } }),
  template({ id: "bubble-tea", name: "Bubble tea", sector: "Boissons, thés glacés", group: "drinks", colors: { background: "#F3E8FF", text: "#4C1D95", label: "#6D28D9" }, stamp: illustrated("art:bubble-tea", "#4C1D95", "#A78BFA", "bubble"), banner: { kind: "pattern", pattern: "dots", background: "#E9D5FF", color: "#7C3AED", strength: 0.3 } }),
  template({ id: "bar-jus", name: "Bar à jus", sector: "Jus, smoothies", group: "drinks", colors: { background: "#1B4332", text: "#FFF3E0", label: "#FFB703" }, stamp: illustrated("art:jus", "#1B4332", "#FFB703"), banner: photo("primeur", 0.25) }),
  template({ id: "bar", name: "Bar à cocktails", sector: "Bar, lounge", group: "drinks", colors: { background: "#140F1F", text: "#FFE9B8", label: "#F2B84B" }, stamp: illustrated("art:cocktail", "#140F1F", "#F2B84B"), banner: photo("bar", 0.4) }),
  template({ id: "brasserie", name: "Brasserie", sector: "Bières, pub", group: "drinks", colors: { background: "#3B2412", text: "#FFE8B0", label: "#F2A900" }, stamp: illustrated("art:biere", "#3B2412", "#F2A900", "circle", "#FFE8B0"), banner: photo("bois", 0.35) }),
  template({ id: "cave", name: "Cave à vin", sector: "Vins, bar à vin", group: "drinks", colors: { background: "#4A0E1F", text: "#F7E7D7", label: "#D9A5A0" }, stamp: illustrated("art:vin", "#4A0E1F", "#D9A5A0", "circle", "#F7E7D7"), banner: photo("cave", 0.35) }),
  template({ id: "torrefacteur", name: "Torréfacteur", sector: "Café de spécialité", group: "drinks", colors: { background: "#F5EBDD", text: "#3E2723", label: "#7B5136" }, stamp: silhouette("bean", "#6F4E37", "#F5EBDD", "#6F4E37"), banner: { kind: "color", color: "#EADBC8" }, decor: decor("cafe", 0.4) }),
  template({ id: "tasse", name: "Tasse fumante", sector: "Coffee shop", group: "drinks", colors: { background: "#2B1A12", text: "#FFF3E0", label: "#D7B899" }, stamp: { ...silhouette("cup", "#F5E1C8", "#2B1A12", "#D7B899"), effect: "ring" }, banner: { kind: "gradient", from: "#6B4630", to: "#2B1A12", angle: 135, style: "radial" }, decor: decor("cafe", 0.4) }),
  template({ id: "smoothie-bar", name: "Smoothie bar", sector: "Jus, smoothies", group: "drinks", colors: { background: "#FFF4E6", text: "#7A2E0E", label: "#C2410C" }, stamp: { ...illustrated("art:smoothie", "#7A2E0E", "#F97316"), border: null, effect: "sticker", emptyColor: "#7A2E0E" }, banner: { kind: "pattern", pattern: "halftone", background: "#FFE0C2", color: "#F97316", strength: 0.35 }, decor: decor("agrumes", 0.75) }),
  template({ id: "a-emporter", name: "À emporter", sector: "Café à emporter", group: "drinks", colors: { background: "#0B3B2E", text: "#F1F8F2", label: "#9BD4B5" }, stamp: { ...illustrated("art:gobelet", "#0B3B2E", "#9BD4B5", "circle", "#F1F8F2"), effect: "badge" }, banner: { kind: "pattern", pattern: "beans", background: "#0B3B2E", color: "#9BD4B5", strength: 0.35 } }),

  // --- Beauté
  template({ id: "barbier", name: "Barbier", sector: "Coiffure homme", group: "beauty", colors: { background: "#111111", text: "#F5E6C8", label: "#C9A86A" }, stamp: { shape: "rosette", icon: "scissors", fill: "#C9A86A", iconColor: "#111111", emptyColor: "#F5E6C8" }, banner: photo("barbier", 0.45) }),
  template({ id: "barbier-vintage", name: "Barbier vintage", sector: "Rasage, barbe", group: "beauty", colors: { background: "#2B2118", text: "#EAD7B7", label: "#C9A26B" }, stamp: { shape: "postage", icon: "art:rasoir", fill: "#EAD7B7", iconColor: "#2B2118", empty: "dashed", emptyColor: "#EAD7B7", emptyIcon: false, rewardIcon: "art:cadeau", tilt: true }, banner: photo("kraft", 0.35) }),
  template({ id: "coiffure", name: "Salon de coiffure", sector: "Coiffure, couleur", group: "beauty", colors: { background: "#F5EFEA", text: "#3A2E2A", label: "#7D6157" }, stamp: illustrated("art:seche-cheveux", "#3A2E2A", "#A1887F", "squircle"), banner: photo("coiffure", 0.15) }),
  template({ id: "beaute", name: "Institut de beauté", sector: "Beauté, esthétique", group: "beauty", colors: { background: "#FFE4EC", text: "#7A1F45", label: "#B0154F" }, stamp: illustrated("art:soin", "#7A1F45", "#E91E63"), banner: photo("beaute", 0.15) }),
  template({ id: "maquillage", name: "Maquillage", sector: "Make-up, cils", group: "beauty", colors: { background: "#1C1C1C", text: "#FFE5EC", label: "#FF6B85" }, stamp: illustrated("art:rouge", "#1C1C1C", "#FF4D6D", "heart", "#FFE5EC"), banner: photo("marbre", 0.1) }),
  template({ id: "onglerie", name: "Onglerie", sector: "Ongles, manucure", group: "beauty", colors: { background: "#2B1B2F", text: "#F8E1F4", label: "#D39BCB" }, stamp: illustrated("art:vernis", "#2B1B2F", "#D39BCB", "rounded"), banner: photo("onglerie", 0.25) }),
  template({ id: "spa", name: "Spa et massage", sector: "Bien-être, yoga", group: "beauty", colors: { background: "#F1EDE4", text: "#3D4A3D", label: "#5E6E52" }, stamp: illustrated("art:lotus", "#3D4A3D", "#A3B18A", "blob"), banner: photo("spa", 0.1) }),
  template({ id: "gentleman", name: "Gentleman", sector: "Barbier, barbe", group: "beauty", colors: { background: "#1B1B1F", text: "#F5F0E6", label: "#C8A165" }, stamp: silhouette("mustache", "#C8A165", "#1B1B1F", "#F5F0E6", "none"), banner: { kind: "gradient", from: "#1B1B1F", to: "#3A2E22", angle: 160 }, decor: decor("barbier", 0.5) }),
  template({ id: "ciseaux", name: "Ciseaux", sector: "Barbier, coiffure", group: "beauty", colors: { background: "#0F2747", text: "#FFFFFF", label: "#E8C07D" }, stamp: silhouette("scissors", "#FFFFFF", "#0F2747", "#E8C07D", "none"), banner: { kind: "pattern", pattern: "stripes", background: "#0F2747", color: "#C62828", strength: 0.45 } }),
  template({ id: "barber-shop", name: "Barber shop", sector: "Barbier américain", group: "beauty", colors: { background: "#F4EDE4", text: "#1F2937", label: "#9F1239" }, stamp: { ...illustrated("art:enseigne", "#1F2937", "#9F1239"), border: null, effect: "sticker", emptyColor: "#1F2937" }, banner: { kind: "pattern", pattern: "stripes", background: "#FFFFFF", color: "#B91C1C", strength: 0.5 } }),
  template({ id: "parfumerie", name: "Parfumerie", sector: "Parfums, cosmétiques", group: "beauty", colors: { background: "#FDF2F8", text: "#701A75", label: "#A21CAF" }, stamp: { ...illustrated("art:parfum", "#701A75", "#E879F9"), border: null, effect: "sticker", emptyColor: "#701A75" }, banner: { kind: "gradient", from: "#FBCFE8", via: "#FDF2F8", to: "#E9D5FF", angle: 120 }, decor: decor("fleurs", 0.7) }),

  // --- Commerces
  template({ id: "primeur", name: "Primeur", sector: "Fruits et légumes", group: "shops", colors: { background: "#2E7D32", text: "#FFFFFF", label: "#E8F5E9" }, stamp: { shape: "circle", icon: "leaf", fill: "#FFFFFF", iconColor: "#2E7D32" }, banner: photo("primeur", 0.3) }),
  template({ id: "boucherie", name: "Boucherie", sector: "Boucherie, charcuterie", group: "shops", colors: { background: "#7F1D1D", text: "#FFF1F1", label: "#FCA5A5" }, stamp: illustrated("art:viande", "#7F1D1D", "#FCA5A5", "shield", "#FFF1F1"), banner: photo("boucherie", 0.3) }),
  template({ id: "poissonnerie", name: "Poissonnerie", sector: "Poissons, fruits de mer", group: "shops", colors: { background: "#0C4A6E", text: "#F0F9FF", label: "#7DD3FC" }, stamp: illustrated("art:poisson", "#0C4A6E", "#7DD3FC"), banner: photo("poissonnerie", 0.25) }),
  template({ id: "fromagerie", name: "Fromagerie", sector: "Fromages, crèmerie", group: "shops", colors: { background: "#FFF7D6", text: "#5B4A14", label: "#8A6508" }, stamp: illustrated("art:fromage", "#5B4A14", "#E0B000"), banner: photo("fromagerie", 0.2) }),
  template({ id: "fleuriste", name: "Fleuriste", sector: "Fleurs, décoration", group: "shops", colors: { background: "#FFF5F5", text: "#8E2441", label: "#B93A62" }, stamp: illustrated("art:tulipe", "#8E2441", "#D45079", "scallop"), banner: photo("fleuriste", 0.15) }),
  template({ id: "librairie", name: "Librairie", sector: "Livres, papeterie", group: "shops", colors: { background: "#2E3A59", text: "#F5F1E6", label: "#E0B458" }, stamp: illustrated("art:livre", "#2E3A59", "#E0B458", "ticket", "#F5F1E6"), banner: photo("librairie", 0.35) }),
  template({ id: "opticien", name: "Opticien", sector: "Lunettes, vue", group: "shops", colors: { background: "#FFFFFF", text: "#0F172A", label: "#64748B" }, stamp: illustrated("art:lunettes", "#0F172A", "#0F172A", "circle", "#F1F5F9"), banner: { kind: "pattern", pattern: "grid", background: "#F1F5F9", color: "#0F172A", strength: 0.15 } }),
  template({ id: "bijouterie", name: "Bijouterie", sector: "Bijoux, montres", group: "shops", colors: { background: "#0B0B0F", text: "#F5E6C8", label: "#D4AF37" }, stamp: illustrated("art:diamant", "#0B0B0F", "#D4AF37", "diamond", "#F5E6C8"), banner: photo("marbre", 0.45) }),
  template({ id: "animalerie", name: "Animalerie", sector: "Animaux, toilettage", group: "shops", colors: { background: "#FFF3E0", text: "#5D4037", label: "#B55D00" }, stamp: illustrated("art:patte", "#5D4037", "#FB8C00"), banner: photo("animalerie", 0.2) }),
  template({ id: "marguerite", name: "Marguerite", sector: "Fleuriste, jardinerie", group: "shops", colors: { background: "#F1F7EE", text: "#1F3D2B", label: "#3F6B4F" }, stamp: { shape: "daisy", icon: "sparkle", fill: "#FFFFFF", iconColor: "#D97706", empty: "dashed", emptyColor: "#3F6B4F", rewardIcon: "gift", effect: "shadow" }, banner: { kind: "color", color: "#DCEBD5" }, decor: decor("fleurs", 0.9) }),
  template({ id: "patte", name: "Petite patte", sector: "Animalerie, toilettage", group: "shops", colors: { background: "#FFF3E0", text: "#5D4037", label: "#B55D00" }, stamp: silhouette("paw", "#FB8C00", "#FFFFFF", "#5D4037", "bone"), banner: { kind: "pattern", pattern: "dots", background: "#FFE0B2", color: "#FB8C00", strength: 0.25 } }),
  template({ id: "etiquette", name: "Étiquette", sector: "Boutique, prêt-à-porter", group: "shops", colors: { background: "#FFFFFF", text: "#111827", label: "#6B7280" }, stamp: { ...pro("shopping-bag", "#111827", "#FFFFFF", "#111827"), shape: "tag" }, banner: { kind: "pattern", pattern: "diamonds", background: "#F3F4F6", color: "#111827", strength: 0.12 } }),

  // --- Services
  template({ id: "lavage", name: "Lavage auto", sector: "Lavage, détailing", group: "services", colors: { background: "#0D47A1", text: "#FFFFFF", label: "#90CAF9" }, stamp: { shape: "shield", icon: "car", fill: "#FFFFFF", iconColor: "#0D47A1", emptyColor: "#FFFFFF" }, banner: photo("lavage", 0.35) }),
  template({ id: "garage", name: "Garage", sector: "Mécanique, entretien", group: "services", colors: { background: "#1F2937", text: "#F9FAFB", label: "#F59E0B" }, stamp: illustrated("art:voiture", "#1F2937", "#F59E0B", "hexagon", "#F9FAFB"), banner: photo("garage", 0.35) }),
  template({ id: "pressing", name: "Pressing", sector: "Pressing, laverie", group: "services", colors: { background: "#E0F2FE", text: "#0C4A6E", label: "#0369A1" }, stamp: { shape: "circle", icon: "shirt", fill: "#FFFFFF", iconColor: "#0284C7", border: "#7DD3FC", emptyColor: "#0C4A6E", empty: "dashed" }, banner: photo("pressing", 0.1) }),
  template({ id: "dentiste", name: "Cabinet dentaire", sector: "Santé, soins", group: "services", colors: { background: "#ECFEFF", text: "#155E75", label: "#0E7490" }, stamp: illustrated("art:dent", "#155E75", "#67E8F9", "squircle"), banner: { kind: "pattern", pattern: "crosses", background: "#CFFAFE", color: "#0891B2", strength: 0.25 } }),
  template({ id: "sport", name: "Salle de sport", sector: "Sport, fitness", group: "services", colors: { background: "#0D0D0D", text: "#FFFFFF", label: "#9AE66E" }, stamp: { shape: "hexagon", icon: "dumbbell", fill: "#9AE66E", iconColor: "#0D0D0D", empty: "solid", emptyColor: "#2A2A2A" }, banner: photo("sport", 0.45) }),
  template({ id: "engrenage", name: "Engrenage", sector: "Garage, réparation", group: "services", colors: { background: "#111827", text: "#F9FAFB", label: "#F59E0B" }, stamp: { shape: "gear", icon: "wrench", fill: "#F59E0B", iconColor: "#111827", empty: "outline", emptyColor: "#6B7280", rewardIcon: "gift" }, banner: { kind: "pattern", pattern: "chevrons", background: "#1F2937", color: "#F59E0B", strength: 0.25 } }),
  template({ id: "gelule", name: "Gélule", sector: "Pharmacie, parapharmacie", group: "services", colors: { background: "#F0FDF4", text: "#14532D", label: "#15803D" }, stamp: { ...silhouette("capsule", "#16A34A", "#FFFFFF", "#15803D", "heart-pulse"), empty: "dashed" }, banner: { kind: "pattern", pattern: "crosses", background: "#DCFCE7", color: "#16A34A", strength: 0.3 } }),
  template({ id: "maison", name: "Maison", sector: "Immobilier, conciergerie", group: "services", colors: { background: "#F8FAFC", text: "#0F172A", label: "#475569" }, stamp: { ...pro("key", "#0F172A", "#FFFFFF", "#0F172A"), shape: "house" }, banner: { kind: "pattern", pattern: "grid", background: "#E2E8F0", color: "#0F172A", strength: 0.15 } }),

  // --- Styles (pour tous les commerces)
  template({ id: "classique", name: "Classique", sector: "Tous commerces", group: "styles", colors: { background: "#1F3A5F", text: "#FFFFFF", label: "#C8D6E5" }, stamp: { shape: "circle", icon: "check", fill: "#FFFFFF", iconColor: "#1F3A5F" }, banner: { kind: "gradient", from: "#1F3A5F", to: "#2F5C93", angle: 135 } }),
  template({ id: "minimal", name: "Minimal", sector: "Sobre et élégant", group: "styles", colors: { background: "#FFFFFF", text: "#111111", label: "#6E6E73" }, stamp: { shape: "circle", icon: "check", fill: "#111111", iconColor: "#FFFFFF", empty: "dashed", emptyColor: "#111111", rewardIcon: "gift" }, banner: { kind: "color", color: "#F2F2F7" } }),
  template({ id: "nuit", name: "Nuit étoilée", sector: "Service premium", group: "styles", colors: { background: "#000000", text: "#FFFFFF", label: "#BDBDBD" }, stamp: { shape: "rounded", icon: "star", fill: "#E9DC7A", iconColor: "#000000", empty: "solid", emptyColor: "#5A5A5A" }, banner: { kind: "pattern", pattern: "stars", background: "#000000", color: "#E9DC7A", strength: 0.3 } }),
  template({ id: "noir-or", name: "Noir et or", sector: "Luxe", group: "styles", colors: { background: "#0A0A0A", text: "#F5E6C8", label: "#C9A86A" }, stamp: { shape: "burst", icon: "crown", fill: "#C9A86A", iconColor: "#0A0A0A", empty: "outline", emptyColor: "#C9A86A", rewardIcon: "gem" }, banner: { kind: "gradient", from: "#0A0A0A", to: "#3A2F1E", angle: 160 } }),
  template({ id: "tampon-encreur", name: "Tampon encreur", sector: "Fait main, artisan", group: "styles", colors: { background: "#F3E9DC", text: "#5A3E2B", label: "#8B5E3C" }, stamp: { shape: "circle", icon: "star", fill: "#8B2E2E", iconColor: "#F3E9DC", empty: "dashed", emptyColor: "#5A3E2B", tilt: true, numbers: true, rewardIcon: "gift" }, banner: photo("kraft", 0) }),
  template({ id: "neon", name: "Néon", sector: "Soirée, gaming", group: "styles", colors: { background: "#12002B", text: "#FFFFFF", label: "#FF6AD5" }, stamp: { shape: "star", icon: "zap", fill: "#FF4FD8", iconColor: "#12002B", empty: "outline", emptyColor: "#00E5FF", rewardIcon: "trophy" }, banner: photo("neon", 0.25) }),
  template({ id: "pastel", name: "Pastel", sector: "Doux et coloré", group: "styles", colors: { background: "#FFF7F0", text: "#4A4A68", label: "#7A6FA0" }, stamp: { shape: "cloud", icon: "heart", fill: "#FF9EB0", iconColor: "#FFFFFF", empty: "faded", emptyColor: "#4A4A68", emptyIcon: true, rewardIcon: "gift" }, banner: { kind: "pattern", pattern: "dots", background: "#FFE4EC", color: "#FFFFFF", strength: 0.8 } }),
  template({ id: "retro", name: "Rétro", sector: "Années 70", group: "styles", colors: { background: "#F4E1C1", text: "#2F4858", label: "#B8394A" }, stamp: { shape: "circle", icon: "sparkle", fill: "#D1495B", iconColor: "#F4E1C1", empty: "solid", emptyColor: "#F4E1C1", rewardIcon: "gift" }, banner: { kind: "pattern", pattern: "stripes", background: "#EDA65A", color: "#F4E1C1", strength: 0.5 } }),
  template({ id: "fete", name: "Fête", sector: "Événements, enfants", group: "styles", colors: { background: "#FFFFFF", text: "#3D2C8D", label: "#C2185B" }, stamp: { shape: "burst", icon: "party-popper", fill: "#3D2C8D", iconColor: "#FFFFFF", empty: "dashed", emptyColor: "#3D2C8D", rewardIcon: "gift" }, banner: photo("confettis", 0) }),
  template({ id: "tropical", name: "Tropical", sector: "Été, vacances", group: "styles", colors: { background: "#0F3D2E", text: "#FFFFFF", label: "#FFD166" }, stamp: { shape: "leaf", icon: "tree-palm", fill: "#FFD166", iconColor: "#0F3D2E", empty: "outline", emptyColor: "#FFFFFF", rewardIcon: "gift" }, banner: photo("tropical", 0.3) }),
  template({ id: "terrazzo", name: "Terrazzo", sector: "Déco, concept store", group: "styles", colors: { background: "#FAF3E8", text: "#3B3B3B", label: "#B5532F" }, stamp: { shape: "blob", icon: "sparkles", fill: "#E07A5F", iconColor: "#FFFFFF", empty: "faded", emptyColor: "#3B3B3B", rewardIcon: "gift" }, banner: photo("terrazzo", 0) }),
  template({ id: "aquarelle", name: "Aquarelle", sector: "Doux, artistique", group: "styles", colors: { background: "#FFF5F7", text: "#5B3758", label: "#8E5B6E" }, stamp: { shape: "scallop", icon: "flower", fill: "#FFFFFF", iconColor: "#B5838D", border: "#E5989B", empty: "faded", emptyColor: "#5B3758", rewardIcon: "gift" }, banner: photo("aquarelle", 0) }),
  template({ id: "royal", name: "Royal", sector: "VIP, premium", group: "styles", colors: { background: "#2E1065", text: "#FDF4FF", label: "#E9C46A" }, stamp: { ...silhouette("crown", "#E9C46A", "#2E1065", "#E9C46A", "gem"), effect: "shadow" }, banner: { kind: "gradient", from: "#5B21B6", to: "#2E1065", angle: 135, style: "radial" } }),
  template({ id: "pop-art", name: "Pop art", sector: "Coloré, fun", group: "styles", colors: { background: "#FFE600", text: "#111111", label: "#5C4B00" }, stamp: { shape: "burst", icon: "zap", fill: "#E4007C", iconColor: "#FFFFFF", empty: "solid", emptyColor: "#FFFFFF", rewardIcon: "trophy", effect: "sticker", iconWeight: "bold" }, banner: { kind: "pattern", pattern: "halftone", background: "#00B7EB", color: "#FFFFFF", strength: 0.5 } }),
  template({ id: "confettis", name: "Confettis", sector: "Fête, anniversaires", group: "styles", colors: { background: "#FFFFFF", text: "#3D2C8D", label: "#C2185B" }, stamp: { shape: "burst", icon: "party-popper", fill: "#3D2C8D", iconColor: "#FFFFFF", empty: "dashed", emptyColor: "#3D2C8D", rewardIcon: "gift", effect: "badge" }, banner: { kind: "color", color: "#F3E8FF" }, decor: decor("fete", 0.9) }),
  template({ id: "jungle", name: "Jungle", sector: "Été, nature", group: "styles", colors: { background: "#0F3D2E", text: "#FFFFFF", label: "#FFD166" }, stamp: { shape: "circle", icon: "tree-palm", fill: "#FFD166", iconColor: "#0F3D2E", empty: "outline", emptyColor: "#FFFFFF", rewardIcon: "gift", effect: "ring" }, banner: { kind: "color", color: "#134E3A" }, decor: decor("feuillage", 0.9) }),
  template({ id: "rayons", name: "Rayons", sector: "Rétro, soleil", group: "styles", colors: { background: "#FFF1E0", text: "#7C2D12", label: "#C2410C" }, stamp: { shape: "circle", icon: "sun", fill: "#EA580C", iconColor: "#FFF1E0", empty: "dashed", emptyColor: "#7C2D12", rewardIcon: "gift", effect: "ring" }, banner: { kind: "pattern", pattern: "sunburst", background: "#FDBA74", color: "#FFF1E0", strength: 0.4 } }),
];

// Appliquer un modèle garde ce qui appartient au commerce : photos, logo, textes, police, disposition.
export function applyTemplate(current: CardDesign, chosen: CardTemplate): CardDesign {
  const keepImage = current.banner.kind === "image" ? current.banner : null;
  return {
    ...chosen.design,
    banner: keepImage ?? chosen.design.banner,
    ...keptByTemplates(current),
    profile: current.profile,
  };
}

// Ce qu'un modèle ou un thème ne touche pas : la photo de fond envoyée, le logo, les textes, la
// police et la disposition choisis par le commerce.
export function keptByTemplates(current: CardDesign): Pick<CardDesign, "backdrop" | "logo" | "balanceLabel" | "fields" | "rulesText" | "font" | "layout"> {
  return {
    backdrop: current.backdrop.kind === "image" ? current.backdrop : { kind: "color" },
    logo: current.logo,
    balanceLabel: current.balanceLabel,
    fields: current.fields,
    rulesText: current.rulesText,
    font: current.font,
    layout: current.layout,
  };
}
