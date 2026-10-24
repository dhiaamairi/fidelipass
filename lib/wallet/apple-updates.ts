// Côté outbox : prévenir les iPhone qu'une carte a changé (messages : lib/wallet/card-messages.ts).
import { and, eq, inArray } from "drizzle-orm";
import { walletRegistrations } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { logInfo } from "@/lib/log";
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
  // 410 : carte retirée du téléphone. 400 : jeton refusé par Apple (BadDeviceToken, le signal envoyé
  // est toujours vide et valide) ; le garder bloquerait à jamais l'événement et les envois suivants.
  const gone = results.filter((r) => r.status === 410 || r.status === 400).map((r) => r.pushToken);
  const failed = results.filter((r) => r.status !== 200 && r.status !== 410 && r.status !== 400);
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
