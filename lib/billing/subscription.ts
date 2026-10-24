// Droits selon l'abonnement (SPEC §10) : trialing, active, past_due → tout ; paused, canceled →
// tableau de bord en lecture seule et relances bloquées. Sans abonnement, l'essai gratuit posé à
// l'inscription (merchants.trial_ends_at) donne tout jusqu'à sa fin, puis la même lecture seule.
// Un commerce bloqué par l'administrateur (merchants.suspended_at) est traité de même.
// Le comptoir et les cartes ne sont JAMAIS concernés (CLAUDE.md règle 8) : seuls dashboardHandler
// et les relances automatiques (absents, anniversaire) consultent ces droits.
import { sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { merchants, subscriptions } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";

const READ_ONLY_STATUSES = new Set(["paused", "canceled"]);

export type MerchantAccess = {
  status: string | null; // statut de l'abonnement ; null tant qu'aucune offre n'a été choisie
  trialEndsAt: Date;
  trialExpired: boolean; // sans abonnement, et l'essai est terminé
  suspended: boolean; // bloqué par l'administrateur de la plateforme
  writable: boolean;
};

export async function merchantAccessWithinTx(tx: Tx): Promise<MerchantAccess> {
  const [merchant] = await tx
    .select({ trialEndsAt: merchants.trialEndsAt, ended: sql<boolean>`${merchants.trialEndsAt} <= now()`, suspendedAt: merchants.suspendedAt })
    .from(merchants);
  if (!merchant) throw new ApiError(404, "MERCHANT_NOT_FOUND");
  const [subscription] = await tx.select({ status: subscriptions.status }).from(subscriptions);
  const status = subscription?.status ?? null;
  const trialExpired = status === null && merchant.ended;
  const suspended = merchant.suspendedAt !== null;
  return {
    status,
    trialEndsAt: merchant.trialEndsAt,
    trialExpired,
    suspended,
    writable: !suspended && (status === null ? !trialExpired : !READ_ONLY_STATUSES.has(status)),
  };
}

export function merchantAccess(merchantId: string): Promise<MerchantAccess> {
  return withMerchant(merchantId, merchantAccessWithinTx);
}

export async function assertDashboardWritable(merchantId: string): Promise<void> {
  const access = await merchantAccess(merchantId);
  if (access.suspended) throw new ApiError(403, "ACCOUNT_SUSPENDED");
  if (!access.writable) throw new ApiError(402, access.trialExpired ? "TRIAL_EXPIRED" : "SUBSCRIPTION_INACTIVE");
}

// Relances automatiques (absents, anniversaire) : arrêtées en même temps que l'écriture.
export async function campaignsAllowed(merchantId: string): Promise<boolean> {
  return (await merchantAccess(merchantId)).writable;
}
