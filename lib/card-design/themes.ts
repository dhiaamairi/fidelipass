// Thèmes « pro » calculés pour un commerce : à partir de la couleur de sa marque, de sa spécialité
// (icône, forme, illustration, photo du métier) et du style choisi. Chaque couleur est corrigée
// pour rester lisible (contrastes vérifiés par les tests, quelle que soit la couleur de départ).
import { contrastRatio, deepen, ensureContrast, mix, readableOn, tint } from "./color";
import { BANNER_DECORS } from "./library";
import { BRAND_STYLES, DEFAULT_DESIGN, type CardDesign } from "./schema";
import type { Specialty } from "./sectors";
import { keptByTemplates } from "./templates";

export type BrandStyle = (typeof BRAND_STYLES)[number];

export const BRAND_STYLE_LABELS: Record<BrandStyle, string> = {
  sober: "Sobre et pro",
  warm: "Chaleureux",
  luxe: "Luxe",
  fun: "Coloré",
  nature: "Nature",
  modern: "Moderne",
};

export type ProTheme = { id: string; name: string; styles: BrandStyle[]; design: CardDesign };

type Input = { specialty: Specialty | null; color: string; style: BrandStyle | null };
type Stamp = CardDesign["stamp"];

const WHITE = "#FFFFFF";

function base(id: string, colors: CardDesign["colors"], stamp: Partial<Stamp> & Pick<Stamp, "fill" | "iconColor">, banner: CardDesign["banner"]): CardDesign {
  return {
    ...DEFAULT_DESIGN,
    template: `theme:${id}`,
    colors,
    stamp: { ...DEFAULT_DESIGN.stamp, iconWeight: "thin", rewardIcon: "gift", ...stamp },
    banner,
  };
}

// Libellés : la couleur de la marque, éclaircie ou assombrie jusqu'à être lisible sur le fond.
const labelOn = (brand: string, background: string) => ensureContrast(brand, background, 4.5);

function recipes({ specialty, color: brand }: Input): ProTheme[] {
  const icon = specialty?.icons[0] ?? "star";
  const shape = specialty?.shape ?? "circle";
  const art = specialty?.art[0] ?? null;
  const photo = specialty?.photo ?? null;
  const themes: ProTheme[] = [];

  // Signature : fond profond de la couleur de marque, tampons blancs, trait fin.
  const deep = deepen(brand, 7);
  themes.push({
    id: "signature",
    name: "Signature",
    styles: ["sober", "luxe", "modern"],
    design: base(
      "signature",
      { background: deep, text: WHITE, label: ensureContrast(tint(brand, 0.6), deep, 4.5) },
      { shape: "circle", icon, fill: WHITE, iconColor: deep, empty: "outline", emptyColor: WHITE },
      { kind: "gradient", from: deep, to: mix(deep, brand, 0.45), angle: 135 },
    ),
  });

  // Épuré : fond très clair teinté, tampons de la couleur de marque, cases en pointillés.
  const light = tint(brand, 0.94);
  const fill = ensureContrast(brand, light, 3);
  themes.push({
    id: "epure",
    name: "Épuré",
    styles: ["sober", "modern", "nature"],
    design: base(
      "epure",
      { background: light, text: ensureContrast(mix(brand, "#000000", 0.65), light, 7), label: labelOn(brand, light) },
      { shape, icon, fill, iconColor: readableOn(fill), empty: "dashed", emptyColor: labelOn(brand, light) },
      { kind: "pattern", pattern: "dots", background: tint(brand, 0.86), color: fill, strength: 0.16 },
    ),
  });

  // Monochrome : noir profond, la marque en seule touche de couleur.
  const accent = ensureContrast(brand, "#111111", 3);
  themes.push({
    id: "monochrome",
    name: "Monochrome",
    styles: ["sober", "modern", "luxe"],
    design: base(
      "monochrome",
      { background: "#111111", text: WHITE, label: "#A1A1AA" },
      { shape: "squircle", icon, fill: accent, iconColor: readableOn(accent), empty: "outline", emptyColor: "#52525B" },
      { kind: "color", color: "#18181B" },
    ),
  });

  // Vitrine : la photo du métier sous les tampons (illustrés s'il y en a pour ce métier).
  if (photo) {
    themes.push({
      id: "vitrine",
      name: "Vitrine",
      styles: ["warm", "fun", "nature"],
      design: base(
        "vitrine",
        { background: deep, text: WHITE, label: ensureContrast(tint(brand, 0.6), deep, 4.5) },
        art
          ? { shape, icon: art, fill: WHITE, iconColor: deep, border: ensureContrast(brand, WHITE, 1.5), empty: "faded", emptyColor: WHITE, emptyIcon: true, rewardIcon: "art:cadeau" }
          : { shape, icon, fill: WHITE, iconColor: deep, empty: "faded", emptyColor: WHITE },
        { kind: "library", id: photo, dim: 0.35 },
      ),
    });
  }

  // Décor : le décor détouré du métier (photos de produits, comme une vitrine, ou illustrations)
  // posé sur la couleur claire de la carte ; tampons blancs bordés de la couleur de marque.
  const decorId = specialty?.decor ?? null;
  if (decorId) {
    const paper = tint(brand, 0.95);
    const ink = ensureContrast(mix(brand, "#000000", 0.6), paper, 7);
    const ring = ensureContrast(brand, WHITE, 3);
    themes.push({
      id: "decor",
      name: "Décor",
      styles: ["warm", "fun", "modern"],
      design: {
        ...base(
          "decor",
          { background: paper, text: ink, label: labelOn(brand, paper) },
          art
            ? { shape, icon: art, fill: WHITE, iconColor: ink, border: ring, empty: "faded", emptyColor: ink, emptyIcon: true, rewardIcon: "art:cadeau", effect: "shadow" }
            : { shape, icon, fill: WHITE, iconColor: ring, border: ring, empty: "faded", emptyColor: ink, effect: "shadow", iconWeight: "regular" },
          { kind: "color", color: paper },
        ),
        decor: { id: decorId, opacity: BANNER_DECORS[decorId].group === "photo" ? 1 : 0.85 },
      },
    });
  }

  // Luxe : noir et or, la marque dans le reflet du bandeau.
  themes.push({
    id: "luxe",
    name: "Noir et or",
    styles: ["luxe"],
    design: base(
      "luxe",
      { background: "#0E0E10", text: "#F5E6C8", label: "#C9A86A" },
      { shape: "rosette", icon, fill: "#C9A86A", iconColor: "#0E0E10", empty: "outline", emptyColor: "#C9A86A", rewardIcon: "gem" },
      { kind: "gradient", from: "#0E0E10", to: mix("#0E0E10", brand, 0.35), angle: 160 },
    ),
  });

  // Couleur vive : la marque en grand, tampons pleins, quadrillage discret.
  const vivid = contrastRatio(readableOn(brand), brand) >= 4.5 ? brand : deepen(brand, 4.5);
  const ink = readableOn(vivid);
  themes.push({
    id: "vif",
    name: "Couleur vive",
    styles: ["fun", "modern"],
    design: base(
      "vif",
      { background: vivid, text: ink, label: ensureContrast(mix(ink, vivid, 0.3), vivid, 3) },
      { shape: shape === "circle" ? "squircle" : shape, icon, fill: ink, iconColor: vivid, empty: "faded", emptyColor: ink, iconWeight: "regular" },
      { kind: "pattern", pattern: "grid", background: mix(vivid, "#000000", 0.08), color: ink, strength: 0.12 },
    ),
  });

  // Chaleureux : papier kraft, tampons penchés comme donnés à la main.
  const cream = "#F6EFE6";
  const warmFill = ensureContrast(brand, cream, 3);
  themes.push({
    id: "chaleureux",
    name: "Fait main",
    styles: ["warm", "nature"],
    design: base(
      "chaleureux",
      { background: cream, text: "#3E2723", label: labelOn(brand, cream) },
      { shape: "circle", icon, fill: warmFill, iconColor: readableOn(warmFill), empty: "dashed", emptyColor: "#6D4C41", tilt: true, iconWeight: "regular" },
      { kind: "library", id: "kraft", dim: 0 },
    ),
  });

  // Nature : tons sauge mêlés à la marque, formes douces.
  const sage = mix("#E8EFE6", brand, 0.08);
  const leaf = ensureContrast(mix(brand, "#4F6B5A", 0.5), sage, 3);
  themes.push({
    id: "nature",
    name: "Nature",
    styles: ["nature", "warm"],
    design: base(
      "nature",
      { background: sage, text: "#22352B", label: labelOn(mix(brand, "#4F6B5A", 0.5), sage) },
      { shape: shape === "circle" ? "blob" : shape, icon, fill: leaf, iconColor: readableOn(leaf), empty: "faded", emptyColor: "#22352B" },
      { kind: "pattern", pattern: "dots", background: mix(sage, "#4F6B5A", 0.12), color: "#22352B", strength: 0.1 },
    ),
  });

  return themes;
}

// Thèmes du style choisi en premier, dans l'ordre des recettes.
export function proThemes(input: Input): ProTheme[] {
  const all = recipes(input);
  if (!input.style) return all;
  const style = input.style;
  return [...all.filter((t) => t.styles.includes(style)), ...all.filter((t) => !t.styles.includes(style))];
}

// Comme un modèle : les photos envoyées, le logo, les textes, la police et la disposition du
// commerce sont gardés.
export function applyTheme(current: CardDesign, theme: ProTheme, profile: CardDesign["profile"]): CardDesign {
  return {
    ...theme.design,
    banner: current.banner.kind === "image" ? current.banner : theme.design.banner,
    ...keptByTemplates(current),
    profile,
  };
}
