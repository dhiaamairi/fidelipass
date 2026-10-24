import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { giftCodeSchema, slugSchema } from "@/lib/api/schemas";
import { getPublicGiftCard } from "@/lib/loyalty/gift-cards";

// Page d'une carte cadeau : commerce, solde, fin de validité. Le code fait office de secret : la
// lecture est limitée par IP pour qu'on ne puisse pas en essayer au hasard.
export const GET = publicHandler(z.object({ slug: slugSchema, code: giftCodeSchema }), async (_ctx, input) => getPublicGiftCard(input.slug, input.code), {
  rateLimit: { scope: "gift-card", limit: 30, windowSeconds: 60 },
});
