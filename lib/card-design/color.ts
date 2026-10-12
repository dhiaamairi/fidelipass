// Calculs de couleur pour les thèmes générés depuis la couleur d'une marque : mélange, contraste
// WCAG et couleur lisible garantie. Couleurs au format #RRGGBB.

type Rgb = [number, number, number];

function toRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

// `amount` de 0 (a) à 1 (b).
export function mix(a: string, b: string, amount: number): string {
  const [x, y] = [toRgb(a), toRgb(b)];
  return toHex([0, 1, 2].map((i) => (x[i] ?? 0) + ((y[i] ?? 0) - (x[i] ?? 0)) * amount) as Rgb);
}

export function luminance(hex: string): number {
  const channel = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = toRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

// Contraste WCAG entre deux couleurs (de 1 à 21).
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const INK = "#111111";
const WHITE = "#FFFFFF";

// Texte le plus lisible sur un fond : blanc ou presque noir.
export function readableOn(background: string): string {
  return contrastRatio(WHITE, background) >= contrastRatio(INK, background) ? WHITE : INK;
}

// La couleur la plus proche de `color` (en l'éclaircissant ou en l'assombrissant) qui atteint le
// contraste `min` sur `background`. Si même le blanc ou le noir n'y suffisent pas, le meilleur des deux.
export function ensureContrast(color: string, background: string, min: number): string {
  if (contrastRatio(color, background) >= min) return color;
  const target = luminance(background) > 0.4 ? INK : WHITE;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 18; i++) {
    const middle = (low + high) / 2;
    if (contrastRatio(mix(color, target, middle), background) >= min) high = middle;
    else low = middle;
  }
  const result = mix(color, target, high);
  return contrastRatio(result, background) >= min ? result : readableOn(background);
}

// Version profonde d'une couleur, sur laquelle un texte blanc reste très lisible (fonds « pro »).
export function deepen(color: string, min = 7): string {
  if (contrastRatio(WHITE, color) >= min) return color;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 18; i++) {
    const middle = (low + high) / 2;
    if (contrastRatio(WHITE, mix(color, "#000000", middle)) >= min) high = middle;
    else low = middle;
  }
  return mix(color, "#000000", high);
}

// Teinte très claire d'une couleur (fonds clairs, bandeaux discrets).
export function tint(color: string, amount: number): string {
  return mix(color, WHITE, amount);
}
