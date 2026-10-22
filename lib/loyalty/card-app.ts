// Carte web « comme une application » (sans Wallet) : installation sur l'écran d'accueil (manifeste),
// reprise du cookie à la première ouverture depuis l'écran d'accueil, abonnement aux notifications
// web. Toujours la carte ACTIVE du client du cookie (ou du jeton de reprise) : toute autre → 404.
import { and, eq, isNull } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { signCardResumeToken, verifyCardResumeToken } from "@/lib/auth/card-link";
import type { CustomerSession } from "@/lib/auth/customer";
import { designHash, parseCardDesign } from "@/lib/card-design/schema";
import { cards, customers, merchants, programs } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { translator } from "@/lib/i18n/catalog";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { deletePushSubscription, upsertPushSubscription, webPushConfigured, type PushTarget } from "@/lib/notify/web-push";

async function assertOwnActiveCard(tx: Tx, session: CustomerSession, cardId: string): Promise<void> {
  const [card] = await tx
    .select({ id: cards.id })
    .from(cards)
    .innerJoin(customers, eq(customers.id, cards.customerId))
    .where(and(eq(cards.id, cardId), eq(cards.customerId, session.customerId), eq(cards.status, "active"), isNull(customers.deletedAt)));
  if (!card) throw new ApiError(404, "CARD_NOT_FOUND");
}

// Manifeste de la carte : nom et couleurs du commerce, logo comme icône. L'adresse d'ouverture porte
// le jeton de reprise après le « # » (lib/auth/card-link.ts).
export async function cardManifest(session: CustomerSession, cardId: string, locale: Locale = DEFAULT_LOCALE) {
  const row = await withMerchant(session.merchantId, async (tx) => {
    await assertOwnActiveCard(tx, session, cardId);
    const [found] = await tx
      .select({ name: merchants.name, slug: merchants.slug, design: programs.design })
      .from(cards)
      .innerJoin(programs, eq(programs.id, cards.programId))
      .innerJoin(merchants, eq(merchants.id, cards.merchantId))
      .where(eq(cards.id, cardId));
    if (!found) throw new ApiError(404, "CARD_NOT_FOUND");
    return found;
  });
  const design = parseCardDesign(row.design);
  const token = await signCardResumeToken({ ...session, cardId });
  const icon = design.logo.mediaId
    ? { src: `/api/v1/public/merchants/${encodeURIComponent(row.slug)}/wallet/logo?v=${designHash(design)}`, sizes: "660x660", type: "image/png" }
    : { src: "/wallet/logo.png", sizes: "660x660", type: "image/png" };
  const t = translator(locale, "public");
  return {
    id: `/c/${cardId}`,
    name: row.name,
    short_name: row.name.length > 12 ? `${row.name.slice(0, 11)}…` : row.name,
    description: t("card.app.description", { merchant: row.name }),
    lang: locale,
    start_url: `/c/${cardId}#k=${token}`,
    scope: `/c/${cardId}`,
    display: "standalone",
    background_color: design.colors.background,
    theme_color: design.colors.background,
    icons: [
      { ...icon, purpose: "any" },
      { ...icon, purpose: "maskable" },
    ],
  };
}

export async function cardResumeLink(session: CustomerSession, cardId: string): Promise<{ token: string }> {
  await withMerchant(session.merchantId, (tx) => assertOwnActiveCard(tx, session, cardId));
  return { token: await signCardResumeToken({ ...session, cardId }) };
}

// Jeton de reprise → session du client, si la carte est toujours la sienne et active.
export async function resumeCardSession(cardId: string, token: string): Promise<CustomerSession> {
  const resume = await verifyCardResumeToken(token);
  if (!resume || resume.cardId !== cardId) throw new ApiError(401, "UNAUTHENTICATED");
  const session = { customerId: resume.customerId, merchantId: resume.merchantId };
  await withMerchant(session.merchantId, (tx) => assertOwnActiveCard(tx, session, cardId)).catch((error: unknown) => {
    throw error instanceof ApiError ? new ApiError(401, "UNAUTHENTICATED") : error;
  });
  return session;
}

export async function subscribeCardPush(session: CustomerSession, cardId: string, subscription: PushTarget): Promise<{ ok: true }> {
  if (!webPushConfigured()) throw new ApiError(503, "PUSH_UNAVAILABLE");
  await withMerchant(session.merchantId, async (tx) => {
    await assertOwnActiveCard(tx, session, cardId);
    await upsertPushSubscription(tx, session.merchantId, cardId, subscription);
  });
  return { ok: true };
}

export async function unsubscribeCardPush(session: CustomerSession, cardId: string, endpoint: string): Promise<{ ok: true }> {
  await withMerchant(session.merchantId, async (tx) => {
    await assertOwnActiveCard(tx, session, cardId);
    await deletePushSubscription(tx, cardId, endpoint);
  });
  return { ok: true };
}
