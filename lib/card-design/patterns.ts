// Motifs de bannière dessinés en SVG (pois, rayures, vagues…), sans image : même rendu sur la
// carte web et dans les images Wallet. Tracés dans le repère du bandeau (375 × 123), étirés ensuite
// à la taille voulue (toutes les images du bandeau ont la même proportion).
import type { SvgNode } from "./render";

export const PATTERNS = {
  dots: { label: "Pois" },
  stripes: { label: "Rayures" },
  grid: { label: "Quadrillage" },
  waves: { label: "Vagues" },
  zigzag: { label: "Zigzag" },
  checks: { label: "Damier" },
  confetti: { label: "Confettis" },
  stars: { label: "Étoiles" },
  hearts: { label: "Cœurs" },
  crosses: { label: "Croix" },
  chevrons: { label: "Chevrons" },
  triangles: { label: "Triangles" },
  rings: { label: "Anneaux" },
  diamonds: { label: "Losanges" },
  scales: { label: "Écailles" },
  sunburst: { label: "Rayons" },
  halftone: { label: "Trame" },
  beans: { label: "Grains de café" },
  leaves: { label: "Feuilles" },
  sparkles: { label: "Étincelles" },
  tartan: { label: "Écossais" },
} as const;

export type PatternId = keyof typeof PATTERNS;
export const PATTERN_IDS = Object.keys(PATTERNS) as [PatternId, ...PatternId[]];

const W = 375;
const H = 123;
const round = (n: number) => Math.round(n * 100) / 100;

// Grille décalée une rangée sur deux (pois, étoiles, cœurs) : positions des motifs.
function staggered(step: number): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  for (let row = 0, y = step / 2; y < H + step; row++, y += step * 0.87) {
    for (let x = row % 2 === 0 ? step / 2 : 0; x < W + step; x += step) points.push({ x: round(x), y: round(y) });
  }
  return points;
}

// Générateur pseudo-aléatoire fixe : les confettis tombent toujours au même endroit.
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const STAR = "M0 -5L1.47 -2.02L4.76 -1.55L2.38 0.77L2.94 4.05L0 2.5L-2.94 4.05L-2.38 0.77L-4.76 -1.55L-1.47 -2.02Z";
const HEART = "M0 4.2C-3.6 1.8 -5 0 -5 -1.9C-5 -3.4 -3.9 -4.5 -2.5 -4.5C-1.5 -4.5 -0.6 -3.9 0 -3.1C0.6 -3.9 1.5 -4.5 2.5 -4.5C3.9 -4.5 5 -3.4 5 -1.9C5 0 3.6 1.8 0 4.2Z";
const LEAF = "M0 -7Q5.5 0 0 7Q-5.5 0 0 -7Z";
const SPARKLE = "M0 -5Q0.8 -0.8 5 0Q0.8 0.8 0 5Q-0.8 0.8 -5 0Q-0.8 -0.8 0 -5Z";
// Grain de café au trait : contour et fente en S (repère centré, avant rotation).
const BEAN = "M-6 0A6 4.2 0 1 1 6 0A6 4.2 0 1 1 -6 0ZM-4.6 1.4C-2 -1.2 2 1.2 4.6 -1.4";

function shapes(id: PatternId, color: string): SvgNode[] {
  const stroke = (d: string, width: number): SvgNode => ({ tag: "path", attrs: { d, fill: "none", stroke: color, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round" } });
  switch (id) {
    case "dots":
      return staggered(16).map((p) => ({ tag: "circle", attrs: { cx: p.x, cy: p.y, r: 2.8, fill: color } }));
    case "stripes": {
      const lines: string[] = [];
      for (let x = -H; x < W + H; x += 18) lines.push(`M${x} ${H + 4}L${x + H + 8} -4`);
      return [stroke(lines.join(""), 6)];
    }
    case "grid": {
      const lines: string[] = [];
      for (let x = 0; x <= W; x += 18) lines.push(`M${x} 0V${H}`);
      for (let y = 6; y <= H; y += 18) lines.push(`M0 ${y}H${W}`);
      return [stroke(lines.join(""), 1.3)];
    }
    case "waves": {
      const rows: string[] = [];
      for (let y = 8; y < H + 10; y += 15) {
        let d = `M-10 ${y}`;
        for (let x = -10; x < W + 20; x += 20) d += `Q${x + 5} ${y - 5} ${x + 10} ${y}T${x + 20} ${y}`;
        rows.push(d);
      }
      return [stroke(rows.join(""), 2.2)];
    }
    case "zigzag": {
      const rows: string[] = [];
      for (let y = 10; y < H + 10; y += 16) {
        let d = `M-6 ${y}`;
        for (let x = -6; x < W + 12; x += 12) d += `L${x + 6} ${y - 5}L${x + 12} ${y}`;
        rows.push(d);
      }
      return [stroke(rows.join(""), 2.2)];
    }
    case "checks": {
      const squares: string[] = [];
      for (let row = 0; row * 16 < H; row++) {
        for (let col = row % 2; col * 16 < W; col += 2) squares.push(`M${col * 16} ${row * 16}h16v16h-16Z`);
      }
      return [{ tag: "path", attrs: { d: squares.join(""), fill: color } }];
    }
    case "confetti": {
      const next = random(7);
      return Array.from({ length: 90 }, (): SvgNode => {
        const x = round(next() * W);
        const y = round(next() * H);
        const angle = Math.round(next() * 180);
        return next() < 0.35
          ? { tag: "circle", attrs: { cx: x, cy: y, r: 2.2, fill: color } }
          : { tag: "rect", attrs: { x: round(x - 4), y: round(y - 1.5), width: 8, height: 3, rx: 1.5, fill: color, transform: `rotate(${angle} ${x} ${y})` } };
      });
    }
    case "stars":
      return staggered(24).map((p) => ({ tag: "path", attrs: { d: STAR, fill: color, transform: `translate(${p.x} ${p.y})` } }));
    case "hearts":
      return staggered(22).map((p) => ({ tag: "path", attrs: { d: HEART, fill: color, transform: `translate(${p.x} ${p.y})` } }));
    case "crosses":
      return staggered(20).map((p) => stroke(`M${p.x - 3.5} ${p.y}H${p.x + 3.5}M${p.x} ${p.y - 3.5}V${p.y + 3.5}`, 2));
    case "chevrons": {
      const rows: string[] = [];
      for (let y = 14; y < H + 16; y += 22) {
        let d = `M-12 ${y}`;
        for (let x = -12; x < W + 24; x += 24) d += `L${x + 12} ${y - 9}L${x + 24} ${y}`;
        rows.push(d);
      }
      return [stroke(rows.join(""), 4.5)];
    }
    case "triangles":
      return staggered(22).map((p) => ({ tag: "path", attrs: { d: `M${p.x} ${round(p.y - 4.5)}L${round(p.x + 5)} ${round(p.y + 4)}L${round(p.x - 5)} ${round(p.y + 4)}Z`, fill: color } }));
    case "rings":
      return [stroke(staggered(26).map((p) => `M${round(p.x - 6)} ${p.y}A6 6 0 1 0 ${round(p.x + 6)} ${p.y}A6 6 0 1 0 ${round(p.x - 6)} ${p.y}`).join(""), 1.8)];
    case "diamonds":
      return [{ tag: "path", attrs: { d: staggered(20).map((p) => `M${p.x} ${round(p.y - 6.5)}L${round(p.x + 4.5)} ${p.y}L${p.x} ${round(p.y + 6.5)}L${round(p.x - 4.5)} ${p.y}Z`).join(""), fill: color } }];
    case "scales": {
      // Écailles : rangées de demi-cercles, décalées d'un demi-cercle une rangée sur deux.
      const rows: string[] = [];
      for (let row = 0, y = 0; y < H + 12; row++, y += 10) {
        const start = row % 2 === 0 ? -20 : -10;
        let d = `M${start} ${y}`;
        for (let x = start; x < W + 20; x += 20) d += `A10 10 0 0 0 ${x + 20} ${y}`;
        rows.push(d);
      }
      return [stroke(rows.join(""), 1.6)];
    }
    case "sunburst": {
      // Rayons alternés partant du centre du bandeau, jusqu'au-delà des bords.
      const cx = W / 2;
      const cy = H / 2;
      const rays = 28;
      const wedges: string[] = [];
      for (let i = 0; i < rays; i += 2) {
        const a1 = (i * 2 * Math.PI) / rays;
        const a2 = ((i + 1) * 2 * Math.PI) / rays;
        wedges.push(`M${cx} ${cy}L${round(cx + 400 * Math.cos(a1))} ${round(cy + 400 * Math.sin(a1))}L${round(cx + 400 * Math.cos(a2))} ${round(cy + 400 * Math.sin(a2))}Z`);
      }
      return [{ tag: "path", attrs: { d: wedges.join(""), fill: color } }];
    }
    case "halftone": {
      // Trame : des points qui grossissent de gauche à droite.
      const dots: SvgNode[] = [];
      for (let row = 0, y = 4; y < H + 6; row++, y += 10) {
        for (let x = row % 2 === 0 ? 4 : 9; x < W + 6; x += 10) dots.push({ tag: "circle", attrs: { cx: x, cy: y, r: round(0.4 + 4.4 * (x / W)), fill: color } });
      }
      return dots;
    }
    case "beans": {
      const next = random(11);
      return staggered(30).map((p) => {
        const node = stroke(BEAN, 1.6);
        return { ...node, attrs: { ...node.attrs, transform: `translate(${p.x} ${p.y}) rotate(${Math.round(next() * 180)})` } };
      });
    }
    case "leaves": {
      const next = random(5);
      return staggered(26).map((p) => ({ tag: "path", attrs: { d: LEAF, fill: color, transform: `translate(${p.x} ${p.y}) rotate(${Math.round(next() * 180)})` } }));
    }
    case "sparkles": {
      const next = random(3);
      return staggered(24).map((p) => ({ tag: "path", attrs: { d: SPARKLE, fill: color, transform: `translate(${p.x} ${p.y}) scale(${round(0.6 + next() * 0.8)})` } }));
    }
    case "tartan": {
      // Écossais : bandes larges et filets dans les deux sens ; les croisements foncent.
      const bands: SvgNode[] = [];
      const band = (x: number, y: number, width: number, height: number, opacity: number): SvgNode => ({ tag: "rect", attrs: { x, y, width, height, fill: color, "fill-opacity": opacity } });
      for (let x = 6; x < W; x += 42) bands.push(band(x, 0, 14, H, 0.5), band(x + 22, 0, 2, H, 0.8));
      for (let y = 8; y < H; y += 42) bands.push(band(0, y, W, 14, 0.5), band(0, y + 22, W, 2, 0.8));
      return bands;
    }
  }
}

// `strength` : opacité du motif (0,1 à 1) ; le fond est posé par la bannière elle-même.
export function patternTree(id: PatternId, color: string, strength: number): SvgNode {
  return {
    tag: "svg",
    attrs: { xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${W} ${H}`, width: W, height: H, preserveAspectRatio: "none" },
    children: [{ tag: "g", attrs: { opacity: round(Math.min(1, Math.max(0.1, strength))) }, children: shapes(id, color) }],
  };
}
