import { z } from "zod";
import { counterHandler, json } from "@/lib/api/handlers";
import { giftAmountSchema } from "@/lib/api/schemas";
import { getCounterGiftSettings, sellGiftCard } from "@/lib/loyalty/gift-cards";
import { counterActor } from "@/lib/loyalty/transactions";

// Ce que la tablette propose pour les cartes cadeaux : la vente (offre Pro, réglage du commerçant)
// et la saisie d'un code tant qu'une carte vendue peut encore servir.
export const GET = counterHandler(z.object({}), async (ctx) => getCounterGiftSettings(ctx.merchantId));

// Vente d'une carte cadeau payée en caisse (Idempotency-Key : rejouer ne vend pas une seconde carte).
export const POST = counterHandler(z.object({ amountCents: giftAmountSchema }), async (ctx, input) => {
  const result = await sellGiftCard(counterActor(ctx), input);
  return json(result, result.replay ? 200 : 201);
});
