// Types renvoyés par l'API publique, et calculs d'affichage de la carte (sans réseau, testables).

import type { Translator } from "@/lib/i18n/translator";
import type { CardDesign } from "@/lib/card-design/schema";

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
    referralBonus: number; // parrainage : bonus du parrain et du filleul (0 = coupé)
    design: CardDesign;
    bannerUrl: string | null;
    backdropUrl: string | null;
    bonuses: string[]; // « Double tampon le mardi »
  };
};

export type CustomerCard = {
  cardId: string;
  firstName: string;
  merchant: { name: string; logoUrl: string | null };
  program: {
    name: string;
    type: "stamps" | "points";
    rewardLabel: string;
    design: CardDesign;
    bannerUrl: string | null;
    backdropUrl: string | null;
    bonuses: string[];
  };
  balance: number;
  goal: number;
  remaining: number;
  rewardAvailable: boolean;
  qrCode: string;
  lastMessage: string | null;
  wallets: { apple: boolean; google: boolean };
  push: { publicKey: string } | null; // notifications web branchées sur ce serveur
  email: { address: string; optedOut: boolean } | null; // adresse masquée
  emailEnabled: boolean;
  referral: { bonus: number; slug: string; code: string } | null; // lien de parrainage
  nfcStand: boolean; // le commerce a un présentoir NFC actif
};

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

export function remainingLabel(
  card: { balance: number; goal: number; type: "stamps" | "points"; rewardLabel: string },
  t: Translator<"common">,
): string {
  if (card.balance >= card.goal) return t("labels.rewardNow", { reward: card.rewardLabel });
  const left = card.goal - Math.max(0, card.balance);
  const unit = t(card.type === "stamps" ? "card.units.stamps" : "card.units.points", { count: left });
  return t("labels.remaining", { count: left, unit, reward: card.rewardLabel });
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
