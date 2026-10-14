// Contenu des offres (dossier initial §4 et §18, « Contrôle d'accès selon l'offre »).
// Essentiel : la carte, le comptoir, les statistiques de base, 3 employés. Pro : en plus les
// campagnes, les automatisations marketing, les groupes de clients, les alertes, le QR du comptoir
// que le client scanne (counter_qr), sans limite d'employés. Le comptoir et les cartes des clients ne dépendent JAMAIS de l'offre (règle 8).
import { ApiError } from "@/lib/api/errors";
import { subscriptions } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import type { Plan } from "./stripe";

export const FEATURES = ["campaigns", "automations", "segments", "alerts", "counter_qr"] as const;
export type Feature = (typeof FEATURES)[number];

const PLAN_FEATURES: Record<Plan, readonly Feature[]> = {
  essential: [],
  pro: FEATURES,
};

export const STAFF_LIMIT: Record<Plan, number | null> = { essential: 3, pro: null };

// L'offre choisie s'applique aussi pendant l'essai. Sans abonnement (Checkout pas encore fait),
// le commerce découvre tout : offre Pro. Une offre inconnue vaut Essentiel.
export function effectivePlan(subscription: { plan: string } | null | undefined): Plan {
  if (!subscription) return "pro";
  return subscription.plan === "pro" ? "pro" : "essential";
}

export function planFeatures(plan: Plan): readonly Feature[] {
  return PLAN_FEATURES[plan];
}

export function planHas(plan: Plan, feature: Feature): boolean {
  return PLAN_FEATURES[plan].includes(feature);
}

export async function merchantPlanWithinTx(tx: Tx): Promise<Plan> {
  const [row] = await tx.select({ plan: subscriptions.plan }).from(subscriptions);
  return effectivePlan(row);
}

export function merchantPlan(merchantId: string): Promise<Plan> {
  return withMerchant(merchantId, merchantPlanWithinTx);
}

export async function hasFeature(merchantId: string, feature: Feature): Promise<boolean> {
  return planHas(await merchantPlan(merchantId), feature);
}

export async function assertFeature(merchantId: string, feature: Feature): Promise<void> {
  if (!(await hasFeature(merchantId, feature))) throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
}
