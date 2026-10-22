import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { unsubscribeCardPush } from "@/lib/loyalty/card-app";

// « Couper les notifications » : l'abonnement de ce navigateur est oublié.
export const POST = publicHandler(
  z.object({ id: z.uuid(), endpoint: z.string().min(1).max(2048) }),
  async (ctx, input) => unsubscribeCardPush(ctx.customer, input.id, input.endpoint),
  { requireCustomer: true, rateLimit: { scope: "card-push", limit: 30, windowSeconds: 60 } },
);
