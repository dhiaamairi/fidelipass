import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { createPortalSession } from "@/lib/billing/stripe";

// Portail client Stripe : moyen de paiement, factures, changement d'offre.
export const POST = dashboardHandler(z.object({}), async (ctx) => createPortalSession(ctx.merchantId, ctx.locale), {
  permission: "billing:manage",
  allowWhenInactive: true,
});
