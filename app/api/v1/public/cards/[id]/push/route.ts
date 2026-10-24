import { z } from "zod";
import { validationKey } from "@/lib/api/errors";
import { publicHandler } from "@/lib/api/handlers";
import { subscribeCardPush } from "@/lib/loyalty/card-app";
import { isAllowedPushEndpoint } from "@/lib/notify/web-push";

const key = z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/).max(200);

// Abonnement du navigateur aux notifications de la carte (PushSubscription.toJSON()).
export const POST = publicHandler(
  z.object({
    id: z.uuid(),
    endpoint: z.string().max(2048).refine(isAllowedPushEndpoint, { message: validationKey("pushEndpoint") }),
    keys: z.object({ p256dh: key, auth: key }),
  }),
  async (ctx, input) => subscribeCardPush(ctx.customer, input.id, { endpoint: input.endpoint, keys: input.keys }),
  { requireCustomer: true, rateLimit: { scope: "card-push", limit: 30, windowSeconds: 60 } },
);
