// Rendu du bandeau d'une carte (les tampons, ou la barre de progression d'un programme à points),
// sous forme d'arbre SVG neutre : converti en chaîne pour les images Apple et Google (serveur),
// en éléments React pour la carte web et l'aperçu du tableau de bord. Une seule géométrie partout.
// Aucun texte dans le dessin : les libellés vivent dans les champs de la carte.
import { STAMP_ICONS, type StampIconId } from "./icons";
import { isArt, type StampArtId } from "./library";
import type { CardDesign, RewardIconValue, StampIconValue } from "./schema";
import { STAMP_SHAPES } from "./shapes";

export type SvgNode = { tag: string; attrs: Record<string, string | number>; children?: SvgNode[] };

// Adresses des images utilisées dans le dessin : chemin public dans le navigateur, data URI côté
// serveur (un SVG transformé en PNG ne va rien chercher sur le réseau).
export type RenderAssets = {
  art: (id: StampArtId, variant: "color" | "empty") => string;
  logo: string | null;
};

export type CardState = { type: "stamps" | "points"; balance: number; goal: number };

// Bandeau Apple Wallet d'une carte de fidélité : 375 × 123 points (Google : même proportion).
export const STRIP = { width: 375, height: 123 } as const;

// Au-delà, des cases deviennent trop petites : une barre de progression est plus lisible.
export const MAX_STAMP_SLOTS = 24;

const round = (n: number) => Math.round(n * 100) / 100;

export function usesStampGrid(state: CardState): boolean {
  return state.type === "stamps" && state.goal >= 1 && state.goal <= MAX_STAMP_SLOTS;
}

// Cases aussi grandes que possible : on essaie 1 à 4 rangées (ou celles choisies par le commerce),
// la dernière centrée si incomplète.
export function stampGrid(
  count: number,
  width: number,
  height: number,
  wanted: CardDesign["layout"]["rows"] = "auto",
): { size: number; positions: { x: number; y: number }[] } {
  const padX = width * 0.06;
  const padY = height * 0.12;
  const gapRatio = 0.22;
  // Rangées imposées : jamais de rangée vide (3 rangées pour 4 tampons en donnent 2).
  const fit = (rows: number) => {
    let r = Math.max(1, Math.min(rows, count));
    while (r > 1 && (r - 1) * Math.ceil(count / r) >= count) r--;
    return r;
  };
  const choices = wanted === "auto" ? [1, 2, 3, 4] : [fit(Number(wanted))];
  let best = { size: 0, rows: 1, cols: count };
  for (const rows of choices) {
    const cols = Math.ceil(count / rows);
    if (rows > 1 && (rows - 1) * cols >= count) continue; // rangée vide
    const byWidth = (width - 2 * padX) / (cols + (cols - 1) * gapRatio);
    const byHeight = (height - 2 * padY) / (rows + (rows - 1) * gapRatio);
    const size = Math.min(byWidth, byHeight);
    if (size > best.size) best = { size, rows, cols };
  }
  const { size, rows, cols } = best;
  const gap = size * gapRatio;
  const top = (height - (rows * size + (rows - 1) * gap)) / 2;
  const positions: { x: number; y: number }[] = [];
  for (let row = 0; row < rows; row++) {
    const inRow = Math.min(cols, count - row * cols);
    const left = (width - (inRow * size + (inRow - 1) * gap)) / 2;
    for (let col = 0; col < inRow; col++) positions.push({ x: round(left + col * (size + gap)), y: round(top + row * (size + gap)) });
  }
  return { size: round(size), positions };
}

// Épaisseur du trait des icônes, dans la grille 24 × 24 de Lucide.
export const ICON_STROKE: Record<CardDesign["stamp"]["iconWeight"], number> = { thin: 1.5, regular: 2, bold: 2.6 };

function iconNode(
  icon: StampIconValue | RewardIconValue,
  box: { cx: number; cy: number; size: number },
  color: string,
  opacity: number,
  empty: boolean,
  assets: RenderAssets,
  weight = ICON_STROKE.regular,
): SvgNode | null {
  if (icon === "none") return null;
  if (icon === "logo" || isArt(icon)) {
    const href = icon === "logo" ? assets.logo : assets.art(icon.slice(4) as StampArtId, empty ? "empty" : "color");
    if (!href) return null;
    const size = icon === "logo" ? box.size : box.size * 1.3; // les illustrations remplissent mieux la case
    return {
      tag: "image",
      attrs: { href, x: round(box.cx - size / 2), y: round(box.cy - size / 2), width: round(size), height: round(size), opacity, preserveAspectRatio: "xMidYMid meet" },
    };
  }
  const nodes = STAMP_ICONS[icon as StampIconId].nodes;
  return {
    tag: "g",
    attrs: {
      transform: `translate(${round(box.cx - box.size / 2)} ${round(box.cy - box.size / 2)}) scale(${round(box.size / 24)})`,
      fill: "none",
      stroke: color,
      "stroke-width": weight,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      opacity,
    },
    children: nodes.map(([tag, attrs]) => ({ tag, attrs: { ...attrs } })),
  };
}

// Chiffres au trait (repère 10 × 16) pour numéroter les cases vides : dessinés, pas écrits, pour
// que l'image soit identique partout sans dépendre d'une police.
const DIGITS = [
  "M5 1C1.7 1 1 4.5 1 8C1 11.5 1.7 15 5 15C8.3 15 9 11.5 9 8C9 4.5 8.3 1 5 1Z",
  "M2.5 4L5.5 1V15",
  "M1.5 4.5C1.5 2.5 3 1 5 1C7 1 8.5 2.5 8.5 4.5C8.5 7.5 1.5 11 1.5 15H8.5",
  "M1.5 2.5C2.3 1.5 3.6 1 5 1C7 1 8.5 2.3 8.5 4.2C8.5 6.2 7 7.6 4.5 7.6C7.3 7.6 9 9.1 9 11.3C9 13.5 7.2 15 5 15C3.4 15 2 14.3 1.2 13.2",
  "M7 15V1L1 10.5H9",
  "M8.5 1H2.2L1.6 7.4C2.5 6.6 3.6 6.2 4.9 6.2C7.3 6.2 9 8 9 10.6C9 13.2 7.2 15 4.8 15C3.3 15 2 14.4 1.2 13.4",
  "M8 2C7.2 1.4 6.2 1 5 1C2.5 1 1 3.6 1 8.5C1 12.6 2.6 15 5 15C7.4 15 9 13.2 9 10.6C9 8.1 7.4 6.4 5.1 6.4C3.2 6.4 1.8 7.5 1.2 9",
  "M1 1H9L4 15",
  "M5 7.4C3 7.4 1.6 6.1 1.6 4.2C1.6 2.3 3 1 5 1C7 1 8.4 2.3 8.4 4.2C8.4 6.1 7 7.4 5 7.4C2.7 7.4 1 8.9 1 11.2C1 13.5 2.7 15 5 15C7.3 15 9 13.5 9 11.2C9 8.9 7.3 7.4 5 7.4Z",
  "M8.8 7C8.2 8.5 6.8 9.6 4.9 9.6C2.6 9.6 1 7.9 1 5.4C1 2.8 2.6 1 5 1C7.4 1 9 3.4 9 7.5C9 12.4 7.5 15 5 15C3.8 15 2.8 14.6 2 14",
];

function numberNode(n: number, box: { cx: number; cy: number; size: number }, color: string, opacity: number): SvgNode {
  const digits = String(n).split("").map(Number);
  const scale = (box.size * 0.62) / 16;
  const width = (digits.length * 10 + (digits.length - 1) * 2) * scale;
  const left = box.cx - width / 2;
  const top = box.cy - 8 * scale;
  return {
    tag: "g",
    attrs: { fill: "none", stroke: color, "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", opacity },
    children: digits.map((digit, i) => ({
      tag: "path",
      attrs: { d: DIGITS[digit] ?? "", transform: `translate(${round(left + i * 12 * scale)} ${round(top)}) scale(${round(scale)})` },
    })),
  };
}

// Réduction autour du centre de la case (repère 100 × 100).
const shrink = (scale: number) => `translate(50 50) scale(${scale}) translate(-50 -50)`;

// Effet d'un tampon rempli, dessiné avec la forme elle-même : cachet (anneau intérieur), ombre
// portée, pastille (la case réduite dans un contour détaché) ou autocollant (bord blanc).
function withEffect(effect: CardDesign["stamp"]["effect"], path: string, stamp: CardDesign["stamp"], face: SvgNode[]): SvgNode[] {
  switch (effect) {
    case "none":
      return face;
    case "ring":
      return [...face, { tag: "path", attrs: { d: path, fill: "none", stroke: stamp.iconColor, "stroke-width": 3.5, "stroke-opacity": 0.55, transform: shrink(0.82) } }];
    case "shadow":
      return [{ tag: "path", attrs: { d: path, fill: "#000000", "fill-opacity": 0.25, transform: "translate(2.5 4.5)" } }, ...face];
    case "badge":
      return [{ tag: "path", attrs: { d: path, fill: "none", stroke: stamp.fill, "stroke-width": 4 } }, { tag: "g", attrs: { transform: shrink(0.8) }, children: face }];
    case "sticker":
      return [
        { tag: "path", attrs: { d: path, fill: "#000000", "fill-opacity": 0.18, stroke: "#000000", "stroke-opacity": 0.18, "stroke-width": 9, "stroke-linejoin": "round", transform: "translate(1.5 3)" } },
        { tag: "path", attrs: { d: path, fill: "#FFFFFF", stroke: "#FFFFFF", "stroke-width": 9, "stroke-linejoin": "round" } },
        ...face,
      ];
  }
}

// Tampons « penchés » : inclinaisons fixes, pour qu'une carte ne bouge pas d'un affichage à l'autre.
const TILTS = [-12, 8, -5, 11, -9, 4, -14, 9, -6, 12, -3, 7];

// Une case (100 × 100 dans son repère), remplie ou vide, posée en (x, y) avec la taille voulue.
// `index` : position de la case (0 = la première), pour l'inclinaison et la numérotation.
export function stampNode(
  design: CardDesign,
  options: { x: number; y: number; size: number; filled: boolean; reward: boolean; index?: number },
  assets: RenderAssets,
): SvgNode {
  const { stamp } = design;
  const shape = STAMP_SHAPES[stamp.shape];
  const icon = options.reward && stamp.rewardIcon !== "none" ? stamp.rewardIcon : stamp.icon;
  const index = options.index ?? 0;
  const tilt = options.filled && stamp.tilt ? (TILTS[index % TILTS.length] ?? 0) : 0;
  const children: SvgNode[] = [];
  if (options.filled) {
    const face: SvgNode[] = [
      { tag: "path", attrs: stamp.border ? { d: shape.path, fill: stamp.fill, stroke: stamp.border, "stroke-width": 5 } : { d: shape.path, fill: stamp.fill } },
    ];
    const node = iconNode(icon, shape.icon, stamp.iconColor, 1, false, assets, ICON_STROKE[stamp.iconWeight]);
    if (node) face.push(node);
    children.push(...withEffect(stamp.effect, shape.path, stamp, face));
  } else {
    const contour: Record<string, string | number> =
      stamp.empty === "outline"
        ? { d: shape.path, fill: "none", stroke: stamp.emptyColor, "stroke-width": 4, "stroke-opacity": 0.9 }
        : stamp.empty === "dashed"
          ? { d: shape.path, fill: "none", stroke: stamp.emptyColor, "stroke-width": 4, "stroke-opacity": 0.9, "stroke-dasharray": "8 7", "stroke-linecap": "round" }
          : stamp.empty === "faded"
          ? { d: shape.path, fill: stamp.emptyColor, "fill-opacity": 0.22 }
          : { d: shape.path, fill: stamp.emptyColor };
    children.push({ tag: "path", attrs: contour });
    const color = stamp.empty === "solid" ? stamp.iconColor : stamp.emptyColor;
    const rewardSlot = options.reward && stamp.rewardIcon !== "none";
    if (stamp.numbers && !rewardSlot) {
      children.push(numberNode(index + 1, shape.icon, color, stamp.empty === "faded" ? 0.8 : 0.7));
    } else if (stamp.emptyIcon || rewardSlot) {
      // La case cadeau garde son icône, même vide : on sait ce qui attend au bout.
      const opacity = stamp.empty === "outline" || stamp.empty === "dashed" ? 0.45 : stamp.empty === "faded" ? 0.55 : 0.4;
      const node = iconNode(icon, shape.icon, color, opacity, true, assets, ICON_STROKE[stamp.iconWeight]);
      if (node) children.push(node);
    }
  }
  const transform = `translate(${options.x} ${options.y}) scale(${round(options.size / 100)})${tilt ? ` rotate(${tilt} 50 50)` : ""}`;
  return { tag: "g", attrs: { transform }, children };
}

function stampsChildren(design: CardDesign, state: CardState, assets: RenderAssets, width: number, height: number): SvgNode[] {
  const { size, positions } = stampGrid(state.goal, width, height, design.layout.rows);
  const filled = Math.max(0, Math.min(state.balance, state.goal));
  return positions.map((p, i) => stampNode(design, { ...p, size, filled: i < filled, reward: i === state.goal - 1, index: i }, assets));
}

// Programme à points (ou objectif très élevé) : barre de progression et case de la récompense.
function progressChildren(design: CardDesign, state: CardState, assets: RenderAssets, width: number, height: number): SvgNode[] {
  const ratio = state.goal > 0 ? Math.max(0, Math.min(1, state.balance / state.goal)) : 0;
  const badge = height * 0.56;
  const padX = width * 0.06;
  const barHeight = height * 0.16;
  const barWidth = width - 2 * padX - badge - width * 0.04;
  const y = (height - barHeight) / 2;
  const { stamp } = design;
  return [
    { tag: "rect", attrs: { x: round(padX), y: round(y), width: round(barWidth), height: round(barHeight), rx: round(barHeight / 2), fill: stamp.emptyColor, "fill-opacity": stamp.empty === "solid" ? 1 : 0.25 } },
    ...(ratio > 0
      ? [{ tag: "rect", attrs: { x: round(padX), y: round(y), width: round(Math.max(barHeight, barWidth * ratio)), height: round(barHeight), rx: round(barHeight / 2), fill: stamp.fill } }]
      : []),
    stampNode(design, { x: round(width - padX - badge), y: round((height - badge) / 2), size: round(badge), filled: ratio >= 1, reward: true }, assets),
  ];
}

export function stripTree(design: CardDesign, state: CardState, assets: RenderAssets, size: { width: number; height: number } = STRIP): SvgNode {
  const { width, height } = size;
  const children = usesStampGrid(state) ? stampsChildren(design, state, assets, width, height) : progressChildren(design, state, assets, width, height);
  return { tag: "svg", attrs: { xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${width} ${height}`, width, height }, children };
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escapeAttr = (value: string | number) => String(value).replace(/[&<>"]/g, (c) => ESCAPES[c] ?? c);

export function svgToString(node: SvgNode): string {
  const attrs = Object.entries(node.attrs)
    .map(([key, value]) => ` ${key}="${escapeAttr(value)}"`)
    .join("");
  const children = node.children?.map(svgToString).join("") ?? "";
  return children ? `<${node.tag}${attrs}>${children}</${node.tag}>` : `<${node.tag}${attrs}/>`;
}
