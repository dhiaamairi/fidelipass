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

// Cases aussi grandes que possible : on essaie 1 à 4 rangées, la dernière centrée si incomplète.
export function stampGrid(count: number, width: number, height: number): { size: number; positions: { x: number; y: number }[] } {
  const padX = width * 0.06;
  const padY = height * 0.12;
  const gapRatio = 0.22;
  let best = { size: 0, rows: 1, cols: count };
  for (let rows = 1; rows <= 4; rows++) {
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

function iconNode(
  icon: StampIconValue | RewardIconValue,
  box: { cx: number; cy: number; size: number },
  color: string,
  opacity: number,
  empty: boolean,
  assets: RenderAssets,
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
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      opacity,
    },
    children: nodes.map(([tag, attrs]) => ({ tag, attrs: { ...attrs } })),
  };
}

// Une case (100 × 100 dans son repère), remplie ou vide, posée en (x, y) avec la taille voulue.
export function stampNode(
  design: CardDesign,
  options: { x: number; y: number; size: number; filled: boolean; reward: boolean },
  assets: RenderAssets,
): SvgNode {
  const { stamp } = design;
  const shape = STAMP_SHAPES[stamp.shape];
  const icon = options.reward && stamp.rewardIcon !== "none" ? stamp.rewardIcon : stamp.icon;
  const children: SvgNode[] = [];
  if (options.filled) {
    children.push({
      tag: "path",
      attrs: stamp.border ? { d: shape.path, fill: stamp.fill, stroke: stamp.border, "stroke-width": 5 } : { d: shape.path, fill: stamp.fill },
    });
    const node = iconNode(icon, shape.icon, stamp.iconColor, 1, false, assets);
    if (node) children.push(node);
  } else {
    const contour: Record<string, string | number> =
      stamp.empty === "outline"
        ? { d: shape.path, fill: "none", stroke: stamp.emptyColor, "stroke-width": 4, "stroke-opacity": 0.9 }
        : stamp.empty === "faded"
          ? { d: shape.path, fill: stamp.emptyColor, "fill-opacity": 0.22 }
          : { d: shape.path, fill: stamp.emptyColor };
    children.push({ tag: "path", attrs: contour });
    // La case cadeau garde son icône, même vide : on sait ce qui attend au bout.
    if (stamp.emptyIcon || (options.reward && stamp.rewardIcon !== "none")) {
      const color = stamp.empty === "solid" ? stamp.iconColor : stamp.emptyColor;
      const opacity = stamp.empty === "outline" ? 0.45 : stamp.empty === "faded" ? 0.55 : 0.4;
      const node = iconNode(icon, shape.icon, color, opacity, true, assets);
      if (node) children.push(node);
    }
  }
  return { tag: "g", attrs: { transform: `translate(${options.x} ${options.y}) scale(${round(options.size / 100)})` }, children };
}

function stampsChildren(design: CardDesign, state: CardState, assets: RenderAssets, width: number, height: number): SvgNode[] {
  const { size, positions } = stampGrid(state.goal, width, height);
  const filled = Math.max(0, Math.min(state.balance, state.goal));
  return positions.map((p, i) => stampNode(design, { ...p, size, filled: i < filled, reward: i === state.goal - 1 }, assets));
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
