// Offres limitées dans le temps (offre Pro) : créées par le patron, affichées sur la carte des
// clients pendant leur période, utilisées au comptoir (une fois par client si l'offre le dit).
// Le comptoir n'est jamais bloqué par l'abonnement (règle 8) : une offre déjà créée reste
// utilisable jusqu'à sa fin, même si le commerce quitte l'offre Pro.
import { and, desc, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import { auditLogs, cards, offers, offerUses } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";

export const OFFER_MAX_DAYS = 366;
const DAY_MS = 86_400_000;

export type CardOffer = { id: string; title: string; details: string | null; endsAt: Date; oncePerCustomer: boolean; used: boolean };

const activeNow = () => and(lte(offers.startsAt, sql`now()`), gt(offers.endsAt, sql`now()`), isNull(offers.stoppedAt));

// Offres en cours pour une carte, avec « déjà utilisée » (offres à usage unique).
export async function cardOffersWithinTx(tx: Tx, cardId: string): Promise<CardOffer[]> {
  const rows = await tx
    .select({
      id: offers.id,
      title: offers.title,
      details: offers.details,
      endsAt: offers.endsAt,
      oncePerCustomer: offers.oncePerCustomer,
      // Noms écrits en clair : une colonne interpolée sortirait sans table et désignerait u.id.
      used: sql<boolean>`EXISTS (SELECT 1 FROM offer_uses u WHERE u.offer_id = offers.id AND u.card_id = ${cardId})`,
    })
    .from(offers)
    .where(activeNow())
    .orderBy(offers.endsAt);
  return rows;
}

export type DashboardOffer = {
  id: string;
  title: string;
  details: string | null;
  startsAt: Date;
  endsAt: Date;
  oncePerCustomer: boolean;
  stoppedAt: Date | null;
  uses: number;
};

export async function listOffers(merchantId: string): Promise<{ offers: DashboardOffer[]; allowed: boolean }> {
  return withMerchant(merchantId, async (tx) => {
    const rows = await tx
      .select({
        id: offers.id,
        title: offers.title,
        details: offers.details,
        startsAt: offers.startsAt,
        endsAt: offers.endsAt,
        oncePerCustomer: offers.oncePerCustomer,
        stoppedAt: offers.stoppedAt,
        uses: sql<number>`(SELECT count(*)::int FROM offer_uses u WHERE u.offer_id = offers.id)`,
      })
      .from(offers)
      .orderBy(desc(offers.createdAt))
      .limit(50);
    return { offers: rows, allowed: planHas(await merchantPlanWithinTx(tx), "offers") };
  });
}

export type OfferInput = { title: string; details?: string | null; startsAt?: Date; endsAt: Date; oncePerCustomer: boolean };

export async function createOffer(merchantId: string, userId: string, input: OfferInput): Promise<DashboardOffer> {
  const startsAt = input.startsAt ?? new Date();
  const invalid = (message: "offerEndAfterStart" | "periodTooLong") => new ApiError(400, "INVALID_INPUT", { fields: [{ path: "endsAt", message: validationKey(message) }] });
  if (input.endsAt <= startsAt || input.endsAt.getTime() <= Date.now()) throw invalid("offerEndAfterStart");
  if (input.endsAt.getTime() - startsAt.getTime() > OFFER_MAX_DAYS * DAY_MS) throw invalid("periodTooLong");
  return withMerchant(merchantId, async (tx) => {
    if (!planHas(await merchantPlanWithinTx(tx), "offers")) throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
    const [offer] = await tx
      .insert(offers)
      .values({ merchantId, title: input.title, details: input.details ?? null, startsAt, endsAt: input.endsAt, oncePerCustomer: input.oncePerCustomer })
      .returning();
    if (!offer) throw new Error("offre non créée");
    await tx.insert(auditLogs).values({ merchantId, actor: `owner:${userId}`, action: "offer.create", target: `offer:${offer.id}` });
    return { ...offer, uses: 0 };
  });
}

// Arrêter une offre avant sa fin (toujours permis, même hors offre Pro).
export async function stopOffer(merchantId: string, userId: string, offerId: string): Promise<{ stopped: true }> {
  return withMerchant(merchantId, async (tx) => {
    const stopped = await tx
      .update(offers)
      .set({ stoppedAt: sql`COALESCE(${offers.stoppedAt}, now())` })
      .where(eq(offers.id, offerId))
      .returning({ id: offers.id });
    if (stopped.length === 0) throw new ApiError(404, "OFFER_NOT_AVAILABLE");
    await tx.insert(auditLogs).values({ merchantId, actor: `owner:${userId}`, action: "offer.stop", target: `offer:${offerId}` });
    return { stopped: true };
  });
}

export type OfferUseActor = { merchantId: string; staffId: string | null; idempotencyKey: string };

// Utilisation au comptoir. Rejouer la même clé renvoie le même résultat ; la carte est verrouillée
// pour que deux tablettes ne valident pas deux fois une offre à usage unique.
export async function useOffer(actor: OfferUseActor, input: { cardToken: string; offerId: string }): Promise<{ offerId: string; usedAt: Date; replay: boolean }> {
  return withMerchant(actor.merchantId, async (tx) => {
    const replay = async () => {
      const [done] = await tx
        .select({ offerId: offerUses.offerId, usedAt: offerUses.createdAt })
        .from(offerUses)
        .where(eq(offerUses.idempotencyKey, actor.idempotencyKey));
      return done ? { ...done, replay: true } : null;
    };
    const first = await replay();
    if (first) return first;

    const [card] = await tx
      .select({ id: cards.id })
      .from(cards)
      .where(and(eq(cards.qrToken, input.cardToken), eq(cards.status, "active")))
      .for("update");
    if (!card) throw new ApiError(404, "CARD_NOT_FOUND");
    const again = await replay(); // une autre requête avec la même clé a pu passer pendant l'attente du verrou
    if (again) return again;

    const [offer] = await tx
      .select({ id: offers.id, oncePerCustomer: offers.oncePerCustomer })
      .from(offers)
      .where(and(eq(offers.id, input.offerId), activeNow()));
    if (!offer) throw new ApiError(409, "OFFER_NOT_AVAILABLE");
    if (offer.oncePerCustomer) {
      const [used] = await tx
        .select({ id: offerUses.id })
        .from(offerUses)
        .where(and(eq(offerUses.offerId, offer.id), eq(offerUses.cardId, card.id)))
        .limit(1);
      if (used) throw new ApiError(409, "OFFER_ALREADY_USED");
    }
    const [use] = await tx
      .insert(offerUses)
      .values({ merchantId: actor.merchantId, offerId: offer.id, cardId: card.id, staffId: actor.staffId, idempotencyKey: actor.idempotencyKey })
      .returning({ usedAt: offerUses.createdAt });
    return { offerId: offer.id, usedAt: use?.usedAt ?? new Date(), replay: false };
  });
}
