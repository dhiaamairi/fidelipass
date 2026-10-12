// Palettes prêtes : couleurs de la carte, des tampons et du fond du bandeau, choisies ensemble et
// lisibles (contraste vérifié par les tests). Appliquer une palette ne touche ni aux formes, ni aux
// icônes, ni aux photos.
import type { CardDesign } from "./schema";

export type Palette = {
  id: string;
  name: string;
  colors: CardDesign["colors"];
  stamp: { fill: string; iconColor: string; emptyColor: string };
  banner: { from: string; to: string };
};

type Row = [id: string, name: string, background: string, text: string, label: string, fill: string, iconColor: string, emptyColor: string, from: string, to: string];

const ROWS: Row[] = [
  ["nuit", "Bleu nuit", "#1F3A5F", "#FFFFFF", "#C8D6E5", "#FFFFFF", "#1F3A5F", "#FFFFFF", "#1F3A5F", "#2F5C93"],
  ["encre", "Noir et or", "#111111", "#F5E6C8", "#C9A86A", "#C9A86A", "#111111", "#F5E6C8", "#111111", "#3A2F1E"],
  ["creme", "Crème et café", "#F6EFE6", "#3E2723", "#8D6E63", "#3E2723", "#F6EFE6", "#3E2723", "#E8D9C5", "#F6EFE6"],
  ["bordeaux", "Bordeaux", "#7A1F2B", "#FFF5F0", "#F2B8A0", "#FFF5F0", "#7A1F2B", "#FFF5F0", "#7A1F2B", "#A23244"],
  ["foret", "Vert forêt", "#1E4D3A", "#F1F8F2", "#A8D5B9", "#F1F8F2", "#1E4D3A", "#F1F8F2", "#1E4D3A", "#2E7155"],
  ["menthe", "Menthe", "#E3F6EF", "#0F4C3A", "#2E7D62", "#0F4C3A", "#E3F6EF", "#0F4C3A", "#C9EEDF", "#E3F6EF"],
  ["corail", "Corail", "#C9402A", "#FFFFFF", "#FFE3DC", "#FFFFFF", "#C9402A", "#FFFFFF", "#C9402A", "#E8743F"],
  ["peche", "Pêche", "#FFE5D4", "#6B2E1F", "#A4472F", "#D0603F", "#FFFFFF", "#6B2E1F", "#FFD3BA", "#FFE5D4"],
  ["lavande", "Lavande", "#EDE7F6", "#3F2A6B", "#6A44B0", "#6A44B0", "#FFFFFF", "#3F2A6B", "#D9CCF0", "#EDE7F6"],
  ["violet", "Violet électrique", "#3A1C71", "#FFFFFF", "#D1B3FF", "#FFD86F", "#3A1C71", "#FFFFFF", "#3A1C71", "#D76D77"],
  ["rose", "Rose poudré", "#F8D7DA", "#6D2E46", "#9C4466", "#6D2E46", "#F8D7DA", "#6D2E46", "#F3C1C6", "#F8D7DA"],
  ["fuchsia", "Fuchsia", "#B0144F", "#FFFFFF", "#F8BBD0", "#FFFFFF", "#B0144F", "#FFFFFF", "#B0144F", "#E91E63"],
  ["ocean", "Océan", "#0B4F6C", "#FFFFFF", "#9AD1D4", "#FFFFFF", "#0B4F6C", "#FFFFFF", "#0B4F6C", "#0E86B0"],
  ["ciel", "Ciel", "#E3F2FD", "#0D3B66", "#1565C0", "#1565C0", "#FFFFFF", "#0D3B66", "#CFE8FC", "#E3F2FD"],
  ["soleil", "Soleil", "#FFC93C", "#3D2C00", "#6B4E00", "#3D2C00", "#FFC93C", "#3D2C00", "#FFC93C", "#FFE08A"],
  ["terracotta", "Terracotta", "#A54B27", "#FFF4E8", "#F5CBA7", "#FFF4E8", "#A54B27", "#FFF4E8", "#A54B27", "#D07A4E"],
  ["olive", "Olive", "#4F6329", "#F7F5E8", "#D4DCA0", "#F7F5E8", "#4F6329", "#F7F5E8", "#4F6329", "#7A8F46"],
  ["sable", "Sable", "#E9DCC9", "#4A3B2A", "#7A6247", "#4A3B2A", "#E9DCC9", "#4A3B2A", "#DCC9AE", "#E9DCC9"],
  ["ardoise", "Ardoise", "#2F3640", "#F5F6FA", "#A4B0BE", "#F5F6FA", "#2F3640", "#F5F6FA", "#2F3640", "#4B5563"],
  ["blanc", "Blanc minimal", "#FFFFFF", "#111111", "#6E6E73", "#111111", "#FFFFFF", "#111111", "#F2F2F7", "#FFFFFF"],
  ["noir", "Noir intense", "#000000", "#FFFFFF", "#9E9E9E", "#FFFFFF", "#000000", "#FFFFFF", "#000000", "#1C1C1E"],
  ["cerise", "Cerise", "#C41E3A", "#FFFFFF", "#FFD1D6", "#FFFFFF", "#C41E3A", "#FFFFFF", "#C41E3A", "#F46036"],
  ["emeraude", "Émeraude et or", "#0B3D2E", "#F4E9C1", "#D4AF37", "#D4AF37", "#0B3D2E", "#F4E9C1", "#0B3D2E", "#14593F"],
  ["pastel", "Pastel", "#FFF7F0", "#4A4A68", "#7A6FA0", "#FF9EB0", "#4A4A68", "#4A4A68", "#FFD6E0", "#C9E4FF"],
];

export const PALETTES: Palette[] = ROWS.map(([id, name, background, text, label, fill, iconColor, emptyColor, from, to]) => ({
  id,
  name,
  colors: { background, text, label },
  stamp: { fill, iconColor, emptyColor },
  banner: { from, to },
}));

// Le bandeau prend aussi la palette quand il n'est pas une photo : couleur, dégradé ou motif.
export function applyPalette(design: CardDesign, palette: Palette): CardDesign {
  const { banner } = design;
  const nextBanner: CardDesign["banner"] =
    banner.kind === "color"
      ? { kind: "color", color: palette.banner.from }
      : banner.kind === "gradient"
        ? { ...banner, from: palette.banner.from, to: palette.banner.to }
        : banner.kind === "pattern"
          ? { ...banner, background: palette.banner.from, color: palette.stamp.fill }
          : banner;
  return { ...design, colors: palette.colors, stamp: { ...design.stamp, ...palette.stamp }, banner: nextBanner };
}
