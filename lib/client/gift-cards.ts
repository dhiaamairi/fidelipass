// Cartes cadeaux côté navigateur : réponses de l'API (dates en ISO) et petites règles d'affichage.
import { formatNumber } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/config";

export type GiftCardState = "active" | "empty" | "expired" | "canceled";

export type CounterGiftSettings = { sell: boolean; redeemable: boolean; presets: number[]; validityMonths: number };

export type CounterGiftCard = {
  code: string;
  balanceCents: number;
  initialCents: number;
  expiresAt: string;
  state: GiftCardState;
  recent: {
    operationId: string;
    kind: "sell" | "redeem";
    amountCents: number;
    createdAt: string;
    voided: boolean;
    staffId: string | null;
    staffName: string | null;
  }[];
};

export type GiftSaleResult = { giftCard: CounterGiftCard; path: string; url: string | null; replay: boolean };
export type GiftOperationResult = { operationId: string; giftCard: CounterGiftCard; replay: boolean };

export type PublicGiftCard = {
  merchant: { name: string; slug: string; logoUrl: string | null; colors: { background: string; text: string; label: string } };
  code: string;
  balanceCents: number;
  initialCents: number;
  expiresAt: string;
  state: GiftCardState;
};

export type GiftCardSettings = { enabled: boolean; validityMonths: number; presets: number[] };
export type DashboardGiftCard = {
  id: string;
  code: string;
  initialCents: number;
  balanceCents: number;
  state: GiftCardState;
  createdAt: string;
  expiresAt: string;
  canceledAt: string | null;
  lastUsedAt: string | null;
};
export type GiftCardsOverview = {
  settings: GiftCardSettings;
  allowed: boolean;
  totals: { count: number; soldCents: number; redeemedCents: number; outstandingCents: number; expiredCents: number };
  cards: DashboardGiftCard[];
};

// « 25,00 € » ; sans centimes quand le montant est rond (« 25 € » sur les boutons des montants proposés).
export function formatCents(locale: Locale, cents: number, options: { compact?: boolean } = {}): string {
  const round = options.compact && cents % 100 === 0;
  return formatNumber(locale, cents / 100, { style: "currency", currency: "EUR", minimumFractionDigits: round ? 0 : 2, maximumFractionDigits: round ? 0 : 2 });
}

// Saisie en euros (« 12,5 », « 12.50 ») → centimes entiers ; null si ce n'est pas un montant.
export function parseEuros(raw: string): number | null {
  const value = raw.trim().replace(/\s/g, "").replace(",", ".").replace(/€$/, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}
