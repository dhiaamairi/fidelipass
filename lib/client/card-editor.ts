// Éditeur de carte du tableau de bord : recherche dans la bibliothèque, cadrage et réduction des
// images avant l'envoi, lisibilité des couleurs. Calculs purs (testés) ; le dessin sur canvas
// reste dans les composants.
import { STAMP_ICONS, STAMP_ICON_IDS, type IconCategory, type StampIconId } from "@/lib/card-design/icons";
import { STAMP_ART, type StampArtId } from "@/lib/card-design/library";

// Bannière envoyée : taille du bandeau Apple en @3x, la plus grande demandée par les Wallet.
export const BANNER_SIZE = { width: 1125, height: 369 } as const;
// Mêmes limites que le serveur (lib/dashboard/media.ts), avec une marge.
export const BANNER_MAX_BYTES = 1000 * 1024;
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

export function searchIcons(query: string, category: IconCategory | "all"): StampIconId[] {
  return STAMP_ICON_IDS.filter((id) => {
    const icon = STAMP_ICONS[id];
    if (category !== "all" && icon.category !== category) return false;
    return !query.trim() || matches(query, icon.label, icon.keywords, id);
  });
}

export function searchArt(query: string): StampArtId[] {
  return (Object.keys(STAMP_ART) as StampArtId[]).filter((id) => !query.trim() || matches(query, STAMP_ART[id].label, STAMP_ART[id].keywords, id));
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

// Contraste WCAG entre deux couleurs #RRGGBB (de 1 à 21).
function luminance(hex: string): number {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

// Google Wallet choisit seul la couleur du texte selon le fond de la carte : clair ou foncé.
export function googleTextColor(background: string): string {
  return contrastRatio(background, "#FFFFFF") >= contrastRatio(background, "#1F1F1F") ? "#FFFFFF" : "#1F1F1F";
}
