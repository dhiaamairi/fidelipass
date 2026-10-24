// Droits selon l'abonnement (SPEC §10) : trialing, active, past_due → tout ; paused, canceled →
// tableau de bord en lecture seule et campagnes bloquées. Le comptoir et les cartes ne sont JAMAIS
// concernés (CLAUDE.md règle 8) : cette vérification n'est faite que par dashboardHandler.
import { ApiError } from "@/lib/api/errors";
import { subscriptions } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";

const READ_ONLY_STATUSES = new Set(["paused", "canceled"]);

export async function subscriptionStatus(merchantId: string): Promise<string | null> {
  return withMerchant(merchantId, async (tx) => {
    const [row] = await tx.select({ status: subscriptions.status }).from(subscriptions);
    return row?.status ?? null;
  });
}

// Pas encore d'abonnement (compte créé, Checkout pas encore fait) : écriture autorisée,
// la spec ne bloque que paused et canceled.
export async function assertDashboardWritable(merchantId: string): Promise<void> {
  const status = await subscriptionStatus(merchantId);
  if (status && READ_ONLY_STATUSES.has(status)) throw new ApiError(402, "SUBSCRIPTION_INACTIVE");
}

// Campagnes et messages automatiques : bloqués si l'abonnement est suspendu ou résilié.
export async function campaignsAllowed(merchantId: string): Promise<boolean> {
  const status = await subscriptionStatus(merchantId);
  return !(status && READ_ONLY_STATUSES.has(status));
}
