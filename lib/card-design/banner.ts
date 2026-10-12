// Fond du bandeau : couleur, dégradé ou photo (bibliothèque ou envoyée par le commerçant), avec
// le voile sombre éventuel. Décrit une fois, dessiné en CSS (carte web) ou en PNG (Wallet).
import { bannerLibraryPath } from "./library";
import type { PatternId } from "./patterns";
import type { CardDesign } from "./schema";

export type BannerBackground = {
  color: string;
  gradient: { from: string; to: string; angle: number } | null;
  pattern: { id: PatternId; color: string; strength: number } | null;
  image: string | null;
  dim: number;
};

export function bannerBackground(design: CardDesign, mediaUrl: (mediaId: string) => string): BannerBackground {
  const { banner } = design;
  const none = { gradient: null, pattern: null, image: null, dim: 0 };
  switch (banner.kind) {
    case "color":
      return { ...none, color: banner.color };
    case "gradient":
      return { ...none, color: banner.from, gradient: { from: banner.from, to: banner.to, angle: banner.angle } };
    case "pattern":
      return { ...none, color: banner.background, pattern: { id: banner.pattern, color: banner.color, strength: banner.strength } };
    case "library":
      return { ...none, color: design.colors.background, image: bannerLibraryPath(banner.id), dim: banner.dim };
    case "image":
      return { ...none, color: design.colors.background, image: mediaUrl(banner.mediaId), dim: banner.dim };
  }
}

// Même écriture CSS pour la carte web et pour next/og (qui accepte linear-gradient en degrés).
export function gradientCss(gradient: { from: string; to: string; angle: number }): string {
  return `linear-gradient(${gradient.angle}deg, ${gradient.from}, ${gradient.to})`;
}

// Adresses des images d'un design pour un commerce : routes publiques, sans donnée personnelle.
export function mediaPath(slug: string, mediaId: string): string {
  return `/api/v1/public/merchants/${encodeURIComponent(slug)}/media/${mediaId}`;
}

export function designAssetUrls(design: CardDesign, slug: string): { logoUrl: string | null; bannerUrl: string | null } {
  const background = bannerBackground(design, (id) => mediaPath(slug, id));
  return { logoUrl: design.logo.mediaId ? mediaPath(slug, design.logo.mediaId) : null, bannerUrl: background.image };
}
