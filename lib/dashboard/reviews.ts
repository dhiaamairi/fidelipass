// Demande d'avis Google (offre Pro) : le patron colle le lien « Demander des avis » de sa fiche
// Google Business ; ses clients revenus au moins REVIEW_MIN_VISITS fois voient un bouton sur leur
// carte. Aucun message n'est envoyé : rien qui ressemble à de la prospection, pas de consentement à
// demander. Seuls des liens Google sont acceptés (le lien s'affiche sur les cartes des clients).
import { eq } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import { auditLogs, merchants } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";

export const REVIEW_MIN_VISITS = 2;

const GOOGLE_DOMAINS = ["google.com", "google.fr", "google.be", "google.lu", "google.ch", "google.it", "google.de", "google.nl", "g.page", "goo.gl", "g.co"];

export function isGoogleReviewUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    return GOOGLE_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

export async function getReviewSettings(merchantId: string): Promise<{ url: string | null; allowed: boolean }> {
  return withMerchant(merchantId, async (tx) => {
    const [row] = await tx.select({ url: merchants.googleReviewUrl }).from(merchants);
    return { url: row?.url ?? null, allowed: planHas(await merchantPlanWithinTx(tx), "reviews") };
  });
}

// Lien posé (offre Pro) ou retiré (toujours permis).
export async function setReviewUrl(merchantId: string, userId: string, url: string | null): Promise<{ url: string | null }> {
  return withMerchant(merchantId, async (tx) => {
    if (url !== null && !planHas(await merchantPlanWithinTx(tx), "reviews")) throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
    await tx.update(merchants).set({ googleReviewUrl: url }).where(eq(merchants.id, merchantId));
    await tx.insert(auditLogs).values({ merchantId, actor: `owner:${userId}`, action: "reviews.update", target: `merchant:${merchantId}`, metadata: { enabled: url !== null } });
    return { url };
  });
}
