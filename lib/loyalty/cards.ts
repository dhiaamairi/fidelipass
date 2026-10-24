// Lectures du comptoir : fiche d'une carte et recherche par téléphone. Jamais le téléphone en réponse.
import { and, desc, eq, isNull } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import { cardOffersWithinTx, type CardOffer } from "./offers";
import { cards, customers, merchants, programs, staff, transactions } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { translator } from "@/lib/i18n/catalog";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { normalizePhone } from "@/lib/phone";
import { activeBonus, bonusName, hourLabel, parseBonusRules, type BonusRule } from "./bonus";
import { progress, rewardAvailable } from "./engine";

export type CounterCardSheet = {
  cardToken: string;
  firstName: string;
  balance: number;
  goal: number;
  remaining: number;
  rewardAvailable: boolean;
  rewardLabel: string;
  programType: "stamps" | "points"; // points : le comptoir demande le montant
  askAmount: boolean; // tampons : champ « montant de l'achat » (option du commerçant)
  bonus: { multiplier: number; until: string | null; label: string } | null; // règle bonus en cours
  offers: CardOffer[]; // offres limitées en cours, « déjà utilisée » pour les offres à usage unique
  recent: {
    transactionId: string;
    type: "earn" | "redeem" | "adjust";
    delta: number;
    createdAt: Date;
    voided: boolean;
    staffId: string | null; // auteur : un employé n'annule que ses propres opérations
    staffName: string | null;
  }[];
};

// Règle bonus en cours au comptoir : « Double tampon jusqu'à 17 h ». Même calcul que l'ajout.
function counterBonus(rules: BonusRule[], type: "stamps" | "points", timezone: string, locale: Locale): CounterCardSheet["bonus"] {
  const active = activeBonus(rules, new Date(), timezone);
  if (!active) return null;
  const t = translator(locale, "common");
  const name = bonusName(active.multiplier, type, t);
  const label = active.until ? t("bonus.activeUntil", { name, until: hourLabel(active.until, t) }) : t("bonus.activeToday", { name });
  return { multiplier: active.multiplier, until: active.until, label };
}

export async function getCounterCard(merchantId: string, cardToken: string, locale: Locale = DEFAULT_LOCALE): Promise<CounterCardSheet> {
  return withMerchant(merchantId, async (tx) => {
    const [card] = await tx
      .select({
        id: cards.id,
        firstName: customers.firstName,
        balance: cards.balance,
        goal: cards.goal,
        rewardLabel: programs.rewardLabel,
        programType: programs.type,
        askAmount: programs.askAmount,
        bonusRules: programs.bonusRules,
        timezone: merchants.timezone,
      })
      .from(cards)
      .innerJoin(customers, eq(customers.id, cards.customerId))
      .innerJoin(programs, eq(programs.id, cards.programId))
      .innerJoin(merchants, eq(merchants.id, cards.merchantId))
      .where(and(eq(cards.qrToken, cardToken), eq(cards.status, "active")));
    if (!card) throw new ApiError(404, "CARD_NOT_FOUND");

    const recent = await tx
      .select({
        transactionId: transactions.id,
        type: transactions.type,
        delta: transactions.delta,
        createdAt: transactions.createdAt,
        voidedAt: transactions.voidedAt,
        staffId: transactions.staffId,
        staffName: staff.name,
      })
      .from(transactions)
      .leftJoin(staff, eq(staff.id, transactions.staffId))
      .where(eq(transactions.cardId, card.id))
      .orderBy(desc(transactions.createdAt))
      .limit(5);

    return {
      cardToken,
      firstName: card.firstName,
      balance: card.balance,
      goal: card.goal,
      remaining: progress(card).remaining,
      rewardAvailable: rewardAvailable(card),
      rewardLabel: card.rewardLabel,
      programType: card.programType,
      // Points : montant indispensable. Tampons : montant facultatif pour le chiffre d'affaires (Pro).
      askAmount: card.programType === "points" || (card.askAmount && planHas(await merchantPlanWithinTx(tx), "revenue")),
      bonus: counterBonus(parseBonusRules(card.bonusRules), card.programType, card.timezone, locale),
      offers: await cardOffersWithinTx(tx, card.id),
      recent: recent.map(({ voidedAt, ...op }) => ({ ...op, voided: voidedAt !== null })),
    };
  });
}

// Recherche exacte : le numéro saisi est normalisé en E.164 avec le pays du commerce.
export async function findCardByPhone(merchantId: string, rawPhone: string): Promise<{ firstName: string; cardToken: string }> {
  return withMerchant(merchantId, async (tx) => {
    const [merchant] = await tx.select({ country: merchants.country }).from(merchants);
    const phone = normalizePhone(rawPhone, merchant?.country ?? "FR");
    if (!phone) throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "phone", message: validationKey("phone") }] });

    const [found] = await tx
      .select({ firstName: customers.firstName, cardToken: cards.qrToken })
      .from(customers)
      .innerJoin(cards, and(eq(cards.customerId, customers.id), eq(cards.status, "active")))
      .where(and(eq(customers.phoneE164, phone), isNull(customers.deletedAt)))
      .orderBy(desc(cards.createdAt))
      .limit(1);
    if (!found) throw new ApiError(404, "CUSTOMER_NOT_FOUND");
    return found;
  });
}
