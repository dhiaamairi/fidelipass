// Quota Google Wallet (SPEC §7.4) : 3 notifications par carte sur 24 h glissantes.
import { and, eq, gt, sql } from "drizzle-orm";
import { notificationQuota } from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tenant";

export const GOOGLE_NOTIFICATIONS_PER_DAY = 3;

// Vrai (et l'envoi est enregistré) si la carte a reçu moins de 3 notifications en 24 h.
// Verrou consultatif par carte : deux handlers simultanés ne peuvent pas dépasser le quota.
export async function tryConsumeNotificationQuota(tx: Tx, cardId: string): Promise<boolean> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${cardId}, 0))`);
  const [row] = await tx
    .select({ sent: sql<number>`count(*)::int` })
    .from(notificationQuota)
    .where(and(eq(notificationQuota.cardId, cardId), gt(notificationQuota.sentAt, sql`now() - interval '24 hours'`)));
  if ((row?.sent ?? 0) >= GOOGLE_NOTIFICATIONS_PER_DAY) return false;
  await tx.insert(notificationQuota).values({ cardId, merchantId: sql`current_setting('app.merchant_id')::uuid` });
  return true;
}

// L'envoi à Google a échoué : la notification n'a pas eu lieu, la place est rendue. Sans cela,
// chaque nouvel essai de l'outbox en consommerait une et la récompense finirait sans notification.
export async function releaseNotificationQuota(tx: Tx, cardId: string): Promise<void> {
  await tx.execute(sql`
    DELETE FROM notification_quota
     WHERE ctid IN (SELECT ctid FROM notification_quota WHERE card_id = ${cardId} ORDER BY sent_at DESC LIMIT 1)`);
}
