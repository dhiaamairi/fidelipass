// Fond du bandeau : couleur, dégradé ou photo (bibliothèque ou envoyée par le commerçant), avec
// le voile sombre éventuel ; et photo de fond de toute la carte. Décrit une fois, dessiné en CSS
// (carte web) ou en PNG (Wallet).
import { bannerDecorPath, bannerLibraryPath } from "./library";
import type { PatternId } from "./patterns";
import type { CardDesign } from "./schema";

export type Gradient = { from: string; to: string; angle: number; via?: string; style?: "linear" | "radial" };

export type BannerBackground = {
  color: string;
  gradient: Gradient | null;
  pattern: { id: PatternId; color: string; strength: number } | null;
  image: string | null;
  // Origine de la photo : fichier de la bibliothèque, ou image envoyée par le commerce (bannière
  // ou fond de carte). Les images Wallet la lisent ainsi sans passer par le réseau.
  photo: "library" | "banner" | "backdrop" | null;
  dim: number;
};

const NONE = { gradient: null, pattern: null, image: null, photo: null, dim: 0 } as const;

export function bannerBackground(design: CardDesign, mediaUrl: (mediaId: string) => string): BannerBackground {
  const { banner } = design;
  switch (banner.kind) {
    case "color":
      return { ...NONE, color: banner.color };
    case "gradient":
      return { ...NONE, color: banner.from, gradient: { from: banner.from, to: banner.to, angle: banner.angle, via: banner.via, style: banner.style } };
    case "pattern":
      return { ...NONE, color: banner.background, pattern: { id: banner.pattern, color: banner.color, strength: banner.strength } };
    case "library":
      return { ...NONE, color: design.colors.background, image: bannerLibraryPath(banner.id), photo: "library", dim: banner.dim };
    case "image":
      return { ...NONE, color: design.colors.background, image: mediaUrl(banner.mediaId), photo: "banner", dim: banner.dim };
  }
}

// Photo de fond de toute la carte (carte web), ou null pour un fond uni.
export function backdropPhoto(design: CardDesign, mediaUrl: (mediaId: string) => string): { image: string; dim: number; blur: boolean } | null {
  const { backdrop } = design;
  if (backdrop.kind === "library") return { image: bannerLibraryPath(backdrop.id), dim: backdrop.dim, blur: backdrop.blur };
  if (backdrop.kind === "image") return { image: mediaUrl(backdrop.mediaId), dim: backdrop.dim, blur: backdrop.blur };
  return null;
}

// Bandeau des cartes Apple et Google : elles n'ont pas de photo de fond, celle de la carte web
// devient leur bandeau (recadrée, sans flou) ; sinon, la bannière choisie.
export function walletStripBackground(design: CardDesign, mediaUrl: (mediaId: string) => string): BannerBackground {
  const { backdrop } = design;
  if (backdrop.kind === "library") return { ...NONE, color: design.colors.background, image: bannerLibraryPath(backdrop.id), photo: "library", dim: backdrop.dim };
  if (backdrop.kind === "image") return { ...NONE, color: design.colors.background, image: mediaUrl(backdrop.mediaId), photo: "backdrop", dim: backdrop.dim };
  return bannerBackground(design, mediaUrl);
}

// Même écriture CSS pour la carte web et pour next/og (linear-gradient en degrés, radial-gradient).
// Radial : la première couleur au centre du bandeau, la dernière dans les coins.
export function gradientCss(gradient: Gradient): string {
  const colors = [gradient.from, ...(gradient.via ? [gradient.via] : []), gradient.to].join(", ");
  return gradient.style === "radial" ? `radial-gradient(circle at 50% 50%, ${colors})` : `linear-gradient(${gradient.angle}deg, ${colors})`;
}

// Décor détouré du bandeau (chemin public), sur la carte web comme dans les images Wallet.
export function stripDecor(design: CardDesign): { image: string; opacity: number } | null {
  return design.decor ? { image: bannerDecorPath(design.decor.id), opacity: design.decor.opacity } : null;
}

// Adresses des images d'un design pour un commerce : routes publiques, sans donnée personnelle.
export function mediaPath(slug: string, mediaId: string): string {
  return `/api/v1/public/merchants/${encodeURIComponent(slug)}/media/${mediaId}`;
}

export function designAssetUrls(design: CardDesign, slug: string): { logoUrl: string | null; bannerUrl: string | null; backdropUrl: string | null } {
  const toPath = (id: string) => mediaPath(slug, id);
  return {
    logoUrl: design.logo.mediaId ? toPath(design.logo.mediaId) : null,
    bannerUrl: bannerBackground(design, toPath).image,
    backdropUrl: backdropPhoto(design, toPath)?.image ?? null,
  };
}
