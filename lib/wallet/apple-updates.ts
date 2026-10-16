// Côté outbox : prévenir les iPhone qu'une carte a changé, et le message de bienvenue.
import { and, eq, inArray, sql } from "drizzle-orm";
import { cards, customers, merchants, programs, walletRegistrations } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { logInfo } from "@/lib/log";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { renderMessage, unitLabel } from "@/lib/messaging/templates";
import { createApnsTransport, type ApnsTransport } from "./apns";

// Aucun appel APNs dans une transaction : lecture, envoi, puis nettoyage dans une autre transaction.
// `removeRegistrationsAfter` (carte expirée, SPEC §9) : les enregistrements sont supprimés une fois
// le signal parti. Un échec autre que 410 lève une erreur : l'outbox réessaiera (signal vide, rejouable).
export async function pushAppleUpdate(
  merchantId: string,
  cardId: string,
  options: { removeRegistrationsAfter?: boolean } = {},
  transport: ApnsTransport = createApnsTransport(),
): Promise<{ sent: number; removed: number }> {
  const registrations = await withMerchant(merchantId, (tx) =>
    tx.select({ pushToken: walletRegistrations.pushToken }).from(walletRegistrations).where(eq(walletRegistrations.cardId, cardId)),
  );
  if (registrations.length === 0) return { sent: 0, removed: 0 };
  if (!process.env.APPLE_PASS_CERT && process.env.NODE_ENV !== "production") {
    logInfo("apns_dev_skip", { cardId, registrations: registrations.length }); // pas de certificat en local
    return { sent: 0, removed: 0 };
  }

  const results = await transport([...new Set(registrations.map((r) => r.pushToken))]);
  const gone = results.filter((r) => r.status === 410).map((r) => r.pushToken); // carte retirée du téléphone
  const failed = results.filter((r) => r.status !== 200 && r.status !== 410);
  const removeAll = options.removeRegistrationsAfter === true && failed.length === 0;

  const removed = await withMerchant(merchantId, async (tx) => {
    if (!removeAll && gone.length === 0) return 0;
    const rows = await tx
      .delete(walletRegistrations)
      .where(
        removeAll
          ? eq(walletRegistrations.cardId, cardId)
          : and(eq(walletRegistrations.cardId, cardId), inArray(walletRegistrations.pushToken, gone)),
      )
      .returning({ deviceLibraryId: walletRegistrations.deviceLibraryId });
    return rows.length;
  });
  if (failed.length > 0) {
    throw new Error(`APNs : ${failed.length} envoi(s) en échec (statuts ${[...new Set(failed.map((f) => f.status))].join(", ")})`);
  }
  return { sent: results.length - gone.length, removed };
}

// Message de bienvenue affiché au dos de la carte (champ « Actualité »), dans la langue du client.
// Rejouable : même texte.
export async function setWelcomeMessage(merchantId: string, cardId: string): Promise<string | null> {
  return withMerchant(merchantId, async (tx) => {
    const [row] = await tx
      .select({ merchant: merchants.name, reward: programs.rewardLabel, goal: cards.goal, type: programs.type, locale: customers.locale })
      .from(cards)
      .innerJoin(programs, eq(programs.id, cards.programId))
      .innerJoin(customers, eq(customers.id, cards.customerId))
      .innerJoin(merchants, eq(merchants.id, cards.merchantId))
      .where(eq(cards.id, cardId));
    if (!row) return null;
    const locale = isLocale(row.locale) ? row.locale : DEFAULT_LOCALE;
    const text = renderMessage(
      "welcomeBody",
      { reward: row.reward, goal: String(row.goal), unit: unitLabel(row.type, row.goal, locale) },
      locale,
    );
    await tx.update(cards).set({ lastMessage: text, updatedAt: sql`now()` }).where(eq(cards.id, cardId));
    return text;
  });
}
