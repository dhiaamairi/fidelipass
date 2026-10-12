// Types renvoyés par l'API publique, et calculs d'affichage de la carte (sans réseau, testables).

export type ProgramDesign = { bg?: string; fg?: string; label?: string; rulesText?: string };

export type PublicMerchant = {
  name: string;
  slug: string;
  logoUrl: string | null;
  program: {
    name: string;
    type: "stamps" | "points";
    goal: number;
    rewardLabel: string;
    welcomeStamps: number;
    design: ProgramDesign | null;
  };
};

export type CustomerCard = {
  cardId: string;
  firstName: string;
  merchant: { name: string; logoUrl: string | null };
  program: { name: string; type: "stamps" | "points"; rewardLabel: string; design: ProgramDesign | null };
  balance: number;
  goal: number;
  remaining: number;
  rewardAvailable: boolean;
  qrCode: string;
  lastMessage: string | null;
  wallets: { apple: boolean; google: boolean };
};

const HEX = /^#[0-9a-fA-F]{6}$/;

// Couleurs du commerce, avec repli sur celles de FidéliPass si le design est absent ou invalide.
export function cardColors(design: ProgramDesign | null | undefined): { bg: string; fg: string; label: string } {
  return {
    bg: design?.bg && HEX.test(design.bg) ? design.bg : "#1F3A5F",
    fg: design?.fg && HEX.test(design.fg) ? design.fg : "#FFFFFF",
    label: design?.label && HEX.test(design.label) ? design.label : "#C8D6E5",
  };
}

// Cases de tampons à dessiner : au-delà de 20, une barre de progression est plus lisible.
export function stampSlots(balance: number, goal: number): { filled: boolean }[] | null {
  if (goal > 20) return null;
  const filled = Math.max(0, Math.min(balance, goal));
  return Array.from({ length: goal }, (_, i) => ({ filled: i < filled }));
}

export function progressPercent(balance: number, goal: number): number {
  if (goal <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((balance / goal) * 100)));
}

export function remainingLabel(card: { balance: number; goal: number; type: "stamps" | "points"; rewardLabel: string }): string {
  if (card.balance >= card.goal) return `${card.rewardLabel} : c'est le moment d'en profiter !`;
  const left = card.goal - Math.max(0, card.balance);
  const unit = card.type === "stamps" ? (left > 1 ? "tampons" : "tampon") : left > 1 ? "points" : "point";
  return `Plus que ${left} ${unit} avant : ${card.rewardLabel}`;
}

export type Platform = "ios" | "android" | "other";

export function detectPlatform(userAgent: string): Platform {
  if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && /Mobile/i.test(userAgent))) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return "other";
}

export type WalletKind = "apple" | "google";

// Wallets proposés, celui du téléphone en premier ; ceux qui ne sont pas configurés sont omis.
export function walletOrder(platform: Platform, wallets: CustomerCard["wallets"]): WalletKind[] {
  const order: WalletKind[] = platform === "android" ? ["google", "apple"] : ["apple", "google"];
  return order.filter((kind) => wallets[kind]);
}
