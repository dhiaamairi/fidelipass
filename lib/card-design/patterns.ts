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
