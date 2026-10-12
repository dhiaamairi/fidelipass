// Fond du bandeau : couleur, dégradé ou photo (bibliothèque ou envoyée par le commerçant), avec
// le voile sombre éventuel. Décrit une fois, dessiné en CSS (carte web) ou en PNG (Wallet).
import { bannerLibraryPath } from "./library";
import type { CardDesign } from "./schema";

export type BannerBackground = { color: string; gradient: [string, string] | null; image: string | null; dim: number };

export function bannerBackground(design: CardDesign, mediaUrl: (mediaId: string) => string): BannerBackground {
  const { banner } = design;
  switch (banner.kind) {
    case "color":
      return { color: banner.color, gradient: null, image: null, dim: 0 };
    case "gradient":
      return { color: banner.from, gradient: [banner.from, banner.to], image: null, dim: 0 };
    case "library":
      return { color: design.colors.background, gradient: null, image: bannerLibraryPath(banner.id), dim: banner.dim };
    case "image":
      return { color: design.colors.background, gradient: null, image: mediaUrl(banner.mediaId), dim: banner.dim };
  }
}

// Adresses des images d'un design pour un commerce : routes publiques, sans donnée personnelle.
export function mediaPath(slug: string, mediaId: string): string {
  return `/api/v1/public/merchants/${encodeURIComponent(slug)}/media/${mediaId}`;
}

export function designAssetUrls(design: CardDesign, slug: string): { logoUrl: string | null; bannerUrl: string | null } {
  const background = bannerBackground(design, (id) => mediaPath(slug, id));
  return { logoUrl: design.logo.mediaId ? mediaPath(slug, design.logo.mediaId) : null, bannerUrl: background.image };
}
