// Images des cartes Wallet selon le design du programme : bandeau et logo Apple (dans le .pkpass),
// bannière et logo Google (adresses publiques que Google vient lire, versionnées par le design).
import { asc, eq } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { renderLogoPng, renderMonogramPng, renderStripPng, type DesignImages } from "@/lib/card-design/png";
import { STRIP, type CardState } from "@/lib/card-design/render";
import { designHash, parseCardDesign, type CardDesign } from "@/lib/card-design/schema";
import { loadDesignMedia } from "@/lib/dashboard/media";
import { findMerchantBySlug } from "@/lib/db/admin";
import { requireEnv } from "@/lib/db/client";
import { merchants, programs } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { monogramLetter, walletLogoPath, walletLogoVersion } from "./logo-url";

export const GOOGLE_HERO = { width: 1032, height: 338 }; // même proportion que le bandeau Apple
export const GOOGLE_LOGO = { width: 660, height: 660 };
const APPLE_LOGO = { width: 160, height: 50 }; // points ; @2x et @3x en plus

// Un bandeau photo en PNG pèse vite 1 Mo en @3x : au-delà de ce poids, l'iPhone utilise le @2x.
const MAX_STRIP_3X_BYTES = 300 * 1024;

// Bandeau cohérent avec la carte : jamais plus de cases remplies que l'objectif.
export function stripState(state: CardState): CardState {
  return { ...state, balance: Math.max(0, Math.min(state.balance, state.goal)) };
}

export async function appleImages(design: CardDesign, state: CardState, images: DesignImages): Promise<{ name: string; buffer: Buffer }[]> {
  const shown = stripState(state);
  const files: { name: string; buffer: Buffer }[] = [];
  for (const scale of [1, 2, 3]) {
    const buffer = await renderStripPng(design, shown, images, { width: STRIP.width * scale, height: STRIP.height * scale });
    if (scale < 3 || buffer.length <= MAX_STRIP_3X_BYTES) files.push({ name: scale === 1 ? "strip.png" : `strip@${scale}x.png`, buffer });
  }
  if (images.logo) {
    for (const scale of [1, 2, 3]) {
      const size = { width: APPLE_LOGO.width * scale, height: APPLE_LOGO.height * scale };
      files.push({ name: scale === 1 ? "logo.png" : `logo@${scale}x.png`, buffer: await renderLogoPng(images.logo, size, { background: null, align: "left", padding: 0 }) });
    }
  }
  return files;
}

const walletBase = (slug: string) => `${requireEnv("APP_URL")}/api/v1/public/merchants/${encodeURIComponent(slug)}/wallet`;

export function googleHeroUrl(slug: string, design: CardDesign, state: CardState): string {
  const { balance, goal } = stripState(state);
  return `${walletBase(slug)}/strip?b=${balance}&g=${goal}&v=${designHash(design)}`;
}

// Logo carré du programme pour Google (affiché dans un cercle) : voir ./logo-url.
export function googleLogoUrl(slug: string, design: CardDesign, merchantName: string): string {
  return `${requireEnv("APP_URL")}${walletLogoPath(slug, design, merchantName)}`;
}

async function activeProgramDesign(slug: string) {
  const merchant = await findMerchantBySlug(slug);
  if (!merchant) throw new ApiError(404, "MEDIA_NOT_FOUND");
  return withMerchant(merchant.merchantId, async (tx) => {
    const [program] = await tx
      .select({ type: programs.type, design: programs.design })
      .from(programs)
      .where(eq(programs.active, true))
      .orderBy(asc(programs.createdAt))
      .limit(1);
    if (!program) throw new ApiError(404, "MEDIA_NOT_FOUND");
    const [owner] = await tx.select({ name: merchants.name }).from(merchants).where(eq(merchants.id, merchant.merchantId));
    const design = parseCardDesign(program.design);
    return { type: program.type, design, merchantName: owner?.name ?? "", images: await loadDesignMedia(tx, design) };
  });
}

// `current` : l'adresse demandée correspond au design actuel (réponse cachée longtemps).
export async function publicStripPng(slug: string, input: { balance: number; goal: number; version: string }) {
  const { type, design, images } = await activeProgramDesign(slug);
  const png = await renderStripPng(design, stripState({ type, balance: input.balance, goal: input.goal }), images, GOOGLE_HERO);
  return { png, current: input.version === designHash(design) };
}

export async function publicLogoPng(slug: string, version: string) {
  const { design, merchantName, images } = await activeProgramDesign(slug);
  const png = images.logo
    ? await renderLogoPng(images.logo, GOOGLE_LOGO, { background: design.colors.background, align: "center", padding: 96 })
    : await renderMonogramPng(monogramLetter(merchantName), GOOGLE_LOGO, design.colors);
  return { png, current: version === walletLogoVersion(design, merchantName) };
}
