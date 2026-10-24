import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { setMarketingConsent } from "@/lib/loyalty/card-app";

// Accord aux offres du commerce, donné ou retiré par le client du cookie depuis sa carte.
export const POST = publicHandler(
  z.object({ marketing: z.boolean() }),
  async (ctx, input) => setMarketingConsent(ctx.customer, input.marketing),
  { requireCustomer: true, rateLimit: { scope: "customer-consent", limit: 30, windowSeconds: 3600 } },
);
