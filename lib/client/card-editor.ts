// Éditeur de carte du tableau de bord : recherche dans la bibliothèque, cadrage et réduction des
// images avant l'envoi, lisibilité des couleurs. Calculs purs (testés) ; le dessin sur canvas
// reste dans les composants.
import { STAMP_ICONS, STAMP_ICON_IDS, type IconCategory, type StampIconId } from "@/lib/card-design/icons";
import { contrastRatio } from "@/lib/card-design/color";
import { artKeywords, artLabel, iconKeywords, iconLabel } from "@/lib/card-design/labels";
import { STAMP_ART, type StampArtId } from "@/lib/card-design/library";
import type { Translator } from "@/lib/i18n/translator";

export { contrastRatio } from "@/lib/card-design/color";

// Bannière envoyée : taille du bandeau Apple en @3x, la plus grande demandée par les Wallet.
export const BANNER_SIZE = { width: 1125, height: 369 } as const;
// Photo de fond de toute la carte, en portrait 2:3 (la carte web la recadre à sa hauteur).
export const BACKDROP_SIZE = { width: 1080, height: 1620 } as const;
// Mêmes limites que le serveur (lib/dashboard/media.ts), avec une marge.
export const BANNER_MAX_BYTES = 1000 * 1024;
export const BACKDROP_MAX_BYTES = 1000 * 1024;
export const LOGO_MAX_BYTES = 500 * 1024;
export const LOGO_MIN_SIDE = 64;
export const LOGO_SIDES = [800, 640, 512, 400, 320, 256] as const; // essais successifs si trop lourd

// Minuscules et sans accents : « café » se trouve en tapant « cafe ».
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function matches(query: string, ...texts: string[]): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const haystack = normalize(texts.join(" "));
  return words.every((word) => haystack.includes(word));
}

// Recherche dans la langue du tableau de bord (`t`) et toujours aussi en français (référence).
export function searchIcons(query: string, category: IconCategory | "all", t?: Translator<"editor">): StampIconId[] {
  return STAMP_ICON_IDS.filter((id) => {
    const icon = STAMP_ICONS[id];
    if (category !== "all" && icon.category !== category) return false;
    const translated = t ? [iconLabel(id, t), iconKeywords(id, t)] : [];
    return !query.trim() || matches(query, icon.label, icon.keywords, id, ...translated);
  });
}

export function searchArt(query: string, t?: Translator<"editor">): StampArtId[] {
  return (Object.keys(STAMP_ART) as StampArtId[]).filter((id) => {
    const translated = t ? [artLabel(id, t), artKeywords(id, t)] : [];
    return !query.trim() || matches(query, STAMP_ART[id].label, STAMP_ART[id].keywords, id, ...translated);
  });
}

export type Size = { width: number; height: number };
// Cadrage choisi par le patron : position de 0 (gauche, haut) à 1 (droite, bas), zoom ≥ 1.
export type Focus = { x: number; y: number; zoom: number };
export const CENTERED: Focus = { x: 0.5, y: 0.5, zoom: 1 };

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

// Zone de la photo à copier pour remplir exactement le cadre, sans déformation (comme
// object-fit: cover), en tenant compte du cadrage choisi.
export function coverSource(source: Size, frame: Size, focus: Focus): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.max(frame.width / source.width, frame.height / source.height) * Math.max(1, focus.zoom);
  const sw = frame.width / scale;
  const sh = frame.height / scale;
  return { sx: (source.width - sw) * clamp(focus.x, 0, 1), sy: (source.height - sh) * clamp(focus.y, 0, 1), sw, sh };
}

// Glisser la photo de (dx, dy) pixels à l'écran, dans un cadre affiché sur `shownWidth` pixels :
// la photo suit le doigt, sans jamais laisser de bord vide.
export function dragFocus(focus: Focus, source: Size, frame: Size, shownWidth: number, dx: number, dy: number): Focus {
  const { sw, sh } = coverSource(source, frame, focus);
  const pxPerSource = shownWidth / sw; // pixels d'écran par pixel de la photo
  const overflowX = (source.width - sw) * pxPerSource;
  const overflowY = (source.height - sh) * pxPerSource;
  return {
    ...focus,
    x: overflowX > 0 ? clamp(focus.x - dx / overflowX, 0, 1) : 0.5,
    y: overflowY > 0 ? clamp(focus.y - dy / overflowY, 0, 1) : 0.5,
  };
}

// Logo réduit à `maxSide` pixels au plus (proportions gardées), sans passer sous 64 px de côté
// quand l'image d'origine le permet. Jamais agrandi.
export function logoSize(source: Size, maxSide: number): Size {
  let scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const shortSide = Math.min(source.width, source.height);
  if (shortSide * scale < LOGO_MIN_SIDE) scale = Math.min(1, LOGO_MIN_SIDE / shortSide);
  return { width: Math.max(1, Math.round(source.width * scale)), height: Math.max(1, Math.round(source.height * scale)) };
}

export function logoTooSmall(source: Size): boolean {
  return Math.min(source.width, source.height) < LOGO_MIN_SIDE;
}

// « data:image/png;base64,AAAA » → « AAAA » (format attendu par POST /dashboard/media).
export function dataUrlBase64(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  return comma === -1 ? "" : dataUrl.slice(comma + 1);
}

// Poids réel des octets d'une chaîne base64.
export function base64Bytes(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

// Google Wallet choisit seul la couleur du texte selon le fond de la carte : clair ou foncé.
export function googleTextColor(background: string): string {
  return contrastRatio(background, "#FFFFFF") >= contrastRatio(background, "#1F1F1F") ? "#FFFFFF" : "#1F1F1F";
}

// Couleur dominante d'un logo (pixels RGBA d'une petite copie) : on ignore le transparent, le
// blanc, le noir et les gris, puis on garde la teinte la plus présente. null : logo sans couleur.
export function dominantColor(pixels: Uint8ClampedArray | number[]): string | null {
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const r = pixels[i] ?? 0;
    const g = pixels[i + 1] ?? 0;
    const b = pixels[i + 2] ?? 0;
    const a = pixels[i + 3] ?? 0;
    if (a < 128) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max < 40 || min > 225 || max - min < 40) continue; // noir, blanc ou gris
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }
  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) if (!best || bucket.count > best.count) best = bucket;
  if (!best) return null;
  const hex = (sum: number) => Math.round(sum / best.count).toString(16).padStart(2, "0");
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`.toUpperCase();
}
