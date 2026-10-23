// Adresse du logo carré du programme (Google Wallet, icône de la carte installée) : celui envoyé
// dans l'éditeur, sinon l'initiale du commerce. Sans dépendance lourde : utilisable partout.
import { designHash, shortHash, type CardDesign } from "@/lib/card-design/schema";

// Initiale du commerce, logo de repli (comme sur la carte web).
export function monogramLetter(merchantName: string): string {
  return (Array.from(merchantName.trim())[0] ?? "?").toLocaleUpperCase("fr");
}

// Version de l'image : le design, et l'initiale quand c'est elle qui sert de logo.
export function walletLogoVersion(design: CardDesign, merchantName: string): string {
  return design.logo.mediaId ? designHash(design) : shortHash(`${designHash(design)}|${monogramLetter(merchantName)}`);
}

export function walletLogoPath(slug: string, design: CardDesign, merchantName: string): string {
  return `/api/v1/public/merchants/${encodeURIComponent(slug)}/wallet/logo?v=${walletLogoVersion(design, merchantName)}`;
}
