// Messages automatiques de la carte (bienvenue, « presque là », récompense) : texte réglé par le
// patron, rempli avec l'état ACTUEL de la carte. Apple le lit au dos de la carte (« Actualité »),
// Google le reçoit en message. Rejouable : le même état donne le même texte.
import { eq, sql } from "drizzle-orm";
import { activeAutomationWithinTx } from "@/lib/automations/store";
import { cards, customers, merchants, programs } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { nearRewardThreshold, rewardAvailable } from "@/lib/loyalty/engine";
import { renderMessage, unitsIn } from "@/lib/messaging/templates";
import { fillMessage } from "@/lib/messaging/tokens";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";

export type CardMessageKind = "welcome" | "near_reward" | "reward";
export type CardMessage = { header: string; body: string };

// null : message coupé, hors de l'offre, carte inactive, ou état dépassé (la récompense a déjà été
// utilisée, le « presque là » a été franchi) quand l'outbox traite l'événement.
export async function renderCardMessage(tx: Tx, cardId: string, kind: CardMessageKind): Promise<CardMessage | null> {
  const [card] = await tx
    .select({
      status: cards.status,
      balance: cards.balance,
      goal: cards.goal,
      firstName: customers.firstName,
      merchant: merchants.name,
      reward: programs.rewardLabel,
      type: programs.type,
      locale: customers.locale,
    })
    .from(cards)
    .innerJoin(customers, eq(customers.id, cards.customerId))
    .innerJoin(programs, eq(programs.id, cards.programId))
    .innerJoin(merchants, eq(merchants.id, cards.merchantId))
    .where(eq(cards.id, cardId));
  if (!card || card.status !== "active") return null;
  // Texte proposé : dans la langue du client ; texte du patron : tel qu'il l'a écrit.
  const settings = await activeAutomationWithinTx(tx, kind, card.locale);
  if (!settings) return null;
  if (kind === "reward" && !rewardAvailable(card)) return null;
  if (kind === "near_reward" && (card.balance < nearRewardThreshold(card.type, card.goal) || rewardAvailable(card))) return null;
  const units = unitsIn(settings.locale);
  return { header: fillMessage(settings.header, card, units), body: fillMessage(settings.body, card, units) };
}

// Merci au parrain (bonus de parrainage reçu) : texte de la plateforme, dans la langue du client.
export async function renderReferralMessage(tx: Tx, cardId: string): Promise<CardMessage | null> {
  const [card] = await tx
    .select({ status: cards.status, merchant: merchants.name, locale: customers.locale })
    .from(cards)
    .innerJoin(customers, eq(customers.id, cards.customerId))
    .innerJoin(merchants, eq(merchants.id, cards.merchantId))
    .where(eq(cards.id, cardId));
  if (!card || card.status !== "active") return null;
  const locale = isLocale(card.locale) ? card.locale : DEFAULT_LOCALE;
  const vars = { merchant: card.merchant };
  return { header: renderMessage("referralHeader", vars, locale), body: renderMessage("referralBody", vars, locale) };
}

export async function storeReferralMessage(merchantId: string, cardId: string): Promise<CardMessage | null> {
  return withMerchant(merchantId, async (tx) => {
    const message = await renderReferralMessage(tx, cardId);
    if (message) await tx.update(cards).set({ lastMessage: message.body, updatedAt: sql`now()` }).where(eq(cards.id, cardId));
    return message;
  });
}

// Côté Apple : le message devient l'« Actualité » de la carte, qui est marquée modifiée.
export async function storeCardMessage(merchantId: string, cardId: string, kind: CardMessageKind): Promise<CardMessage | null> {
  return withMerchant(merchantId, async (tx) => {
    const message = await renderCardMessage(tx, cardId, kind);
    if (message) await tx.update(cards).set({ lastMessage: message.body, updatedAt: sql`now()` }).where(eq(cards.id, cardId));
    return message;
  });
}
