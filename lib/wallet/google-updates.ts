// Côté outbox : synchronisation des cartes Google Wallet. Aucun appel à Google dans une transaction.
import { and, eq } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { CustomerSession } from "@/lib/auth/customer";
import { cards } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { logInfo } from "@/lib/log";
import { renderMessage } from "@/lib/messaging/templates";
import type { WalletUpdateReason } from "@/lib/outbox/payloads";
import {
  addMessage,
  createLoyaltyObject,
  googleSaveUrl,
  loadGoogleCardData,
  loadGoogleProgramData,
  saveGoogleObjectId,
  updateLoyaltyObject,
  upsertLoyaltyClass,
} from "./google";
import { createGoogleWalletHttp, googleWalletConfigured, type GoogleWalletHttp } from "./google-http";
import { renderCardMessage, renderReferralMessage } from "./card-messages";
import { releaseNotificationQuota, tryConsumeNotificationQuota } from "./quota";

// Sans compte Google (en local, ou MVP lancé sans Wallet) : on saute. Le reste du handler (Apple,
// notification web, e-mail) continue ; les réglages du tableau de bord disent « non branché ».
function googleReady(event: string, context: Record<string, string>): boolean {
  if (googleWalletConfigured()) return true;
  logInfo(`${event}_skip`, context);
  return false;
}

export async function syncGoogleClass(
  merchantId: string,
  programId: string,
  http: GoogleWalletHttp = createGoogleWalletHttp(),
): Promise<void> {
  if (!googleReady("google_class", { programId })) return;
  const program = await withMerchant(merchantId, (tx) => loadGoogleProgramData(tx, programId));
  if (program) await upsertLoyaltyClass(http, program);
}

export async function createGoogleCard(
  merchantId: string,
  cardId: string,
  http: GoogleWalletHttp = createGoogleWalletHttp(),
): Promise<void> {
  if (!googleReady("google_create", { cardId })) return;
  const card = await withMerchant(merchantId, (tx) => loadGoogleCardData(tx, cardId));
  if (!card || card.expired) return;
  await createLoyaltyObject(http, card);
  await withMerchant(merchantId, (tx) => saveGoogleObjectId(tx, cardId));
}

// Solde complet ; « presque là », récompense débloquée ou utilisée → message, avec notification si
// le quota (3 / carte / 24 h) le permet, sinon sans notification (SPEC §7.4).
export async function updateGoogleCard(
  merchantId: string,
  cardId: string,
  reason: WalletUpdateReason,
  eventId: number,
  http: GoogleWalletHttp = createGoogleWalletHttp(),
): Promise<void> {
  if (!googleReady("google_update", { cardId })) return;
  const card = await withMerchant(merchantId, (tx) => loadGoogleCardData(tx, cardId));
  // Objet pas encore créé : sa création (wallet.google.create) enverra l'état complet.
  if (!card?.googleObjectId) return;
  await updateLoyaltyObject(http, card);
  const message = await withMerchant(merchantId, async (tx) => {
    if (reason === "reward" || reason === "near_reward") return renderCardMessage(tx, cardId, reason);
    if (reason === "referral") return renderReferralMessage(tx, cardId);
    if (reason !== "redeem") return null;
    const vars = { reward: card.program.rewardLabel };
    return { header: renderMessage("redeemHeader", vars, card.locale), body: renderMessage("redeemBody", vars, card.locale) };
  });
  if (!message) return;
  const notify = await withMerchant(merchantId, (tx) => tryConsumeNotificationQuota(tx, cardId));
  try {
    await addMessage(http, cardId, { id: `evt-${eventId}`, ...message, notify }); // même identifiant si l'événement est rejoué
  } catch (error) {
    if (notify) await withMerchant(merchantId, (tx) => releaseNotificationQuota(tx, cardId));
    throw error;
  }
}

// Le message de bienvenue a besoin de l'objet : s'il n'est pas encore créé, l'outbox réessaiera.
export async function welcomeGoogleCard(
  merchantId: string,
  cardId: string,
  eventId: number,
  http: GoogleWalletHttp = createGoogleWalletHttp(),
): Promise<void> {
  if (!googleReady("google_welcome", { cardId })) return;
  const card = await withMerchant(merchantId, (tx) => loadGoogleCardData(tx, cardId));
  if (!card || card.expired) return;
  if (!card.googleObjectId) throw new Error("carte Google pas encore créée");
  const message = await withMerchant(merchantId, (tx) => renderCardMessage(tx, cardId, "welcome"));
  if (!message) return;
  await addMessage(http, cardId, { id: `evt-${eventId}`, ...message, notify: false });
}

// GET /public/cards/{id}/google : si l'objet n'existe pas encore (outbox en retard), il est créé
// ici, car le lien d'ajout ne contient que { id, classId }.
export async function customerGoogleSaveUrl(
  session: CustomerSession,
  cardId: string,
  http: GoogleWalletHttp = createGoogleWalletHttp(),
): Promise<string> {
  if (!googleWalletConfigured()) throw new ApiError(503, "WALLET_UNAVAILABLE");
  const card = await withMerchant(session.merchantId, async (tx) => {
    const [owned] = await tx
      .select({ id: cards.id })
      .from(cards)
      .where(and(eq(cards.id, cardId), eq(cards.customerId, session.customerId), eq(cards.status, "active")));
    return owned ? loadGoogleCardData(tx, cardId) : null;
  });
  if (!card) throw new ApiError(404, "CARD_NOT_FOUND");
  if (!card.googleObjectId) {
    await createLoyaltyObject(http, card);
    await withMerchant(session.merchantId, (tx) => saveGoogleObjectId(tx, cardId));
  }
  return googleSaveUrl(cardId, card.program.programId);
}
