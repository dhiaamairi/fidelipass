import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { createCheckoutSession } from "@/lib/billing/stripe";

const schema = z.object({ plan: z.enum(["essential", "pro"]), interval: z.enum(["month", "year"]).default("month") });

// Toujours permis, même abonnement en pause : c'est par là que le patron régularise.
export const POST = dashboardHandler(schema, async (ctx, input) => createCheckoutSession(ctx.merchantId, input, ctx.locale), {
  permission: "billing:manage",
  allowWhenInactive: true,
});
