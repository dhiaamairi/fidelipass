// RGPD — anonymisation d'un client (SPEC §9). Les transactions restent (statistiques justes,
// personne non identifiable) ; le client et ses cartes ne sont plus reliables à une personne.
import { and, eq, inArray, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { auditLogs, cards, customers, otpCodes, outboxEvents, pushSubscriptions } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { enqueueOutbox } from "@/lib/outbox/enqueue";

export const ERASED_FIRST_NAME = "Client supprimé";

// `actor` : owner:<uuid> | staff:<uuid> | customer:<uuid> | system. Renvoie faux si déjà anonymisé.
export async function eraseCustomer(merchantId: string, customerId: string, actor: string): Promise<{ erased: boolean }> {
  return withMerchant(merchantId, async (tx) => {
    const [customer] = await tx
      .select({ phoneE164: customers.phoneE164, email: customers.email, deletedAt: customers.deletedAt })
      .from(customers)
      .where(eq(customers.id, customerId))
      .for("update");
    if (!customer) throw new ApiError(404, "CUSTOMER_NOT_FOUND");
    if (customer.deletedAt) return { erased: false };

    await tx
      .update(customers)
      .set({
        firstName: ERASED_FIRST_NAME,
        phoneE164: `deleted:${customerId}`,
        birthday: null,
        consentMarketingAt: null,
        email: null,
        emailOptOutAt: null,
        deletedAt: sql`now()`,
      })
      .where(eq(customers.id, customerId));

    // Cartes expirées : la carte Apple/Google passe à l'état expiré via l'outbox. Les
    // enregistrements Apple (wallet_registrations) sont supprimés par ce handler juste APRÈS le
    // signal APNs : les supprimer ici empêcherait l'iPhone d'apprendre l'expiration.
    const expired = await tx
      .update(cards)
      .set({ status: "expired", lastMessage: null, updatedAt: sql`now()` }) // le dernier message peut contenir le prénom
      .where(eq(cards.customerId, customerId))
      .returning({ id: cards.id });
    for (const card of expired) await enqueueOutbox(tx, "wallet.update", { cardId: card.id, reason: "expire" });
    // Notifications web : l'adresse d'abonnement identifie l'appareil, elle part tout de suite.
    if (expired.length > 0) await tx.delete(pushSubscriptions).where(inArray(pushSubscriptions.cardId, expired.map((card) => card.id)));

    await tx.delete(otpCodes).where(eq(otpCodes.phoneE164, customer.phoneE164));
    // SMS pas encore partis pour ce numéro : inutile de les envoyer, et on efface le numéro.
    await tx
      .delete(outboxEvents)
      .where(
        and(
          eq(outboxEvents.kind, "sms.send"),
          inArray(outboxEvents.status, ["pending"]),
          sql`${outboxEvents.payload}->>'phone' = ${customer.phoneE164}`,
        ),
      );
    // De même pour les e-mails pas encore partis vers son adresse (bienvenue, récompense, code).
    if (customer.email) {
      await tx
        .delete(outboxEvents)
        .where(
          and(
            eq(outboxEvents.kind, "email.send"),
            inArray(outboxEvents.status, ["pending"]),
            sql`${outboxEvents.payload}->>'to' = ${customer.email}`,
          ),
        );
    }
    await tx.insert(auditLogs).values({ merchantId, actor, action: "customer.erase", target: `customer:${customerId}` });
    return { erased: true };
  });
}
