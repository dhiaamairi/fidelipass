import { z } from "zod";
import { counterHandler, json } from "@/lib/api/handlers";
import { cardTokenSchema } from "@/lib/api/schemas";
import { useOffer } from "@/lib/loyalty/offers";

// Offre limitée validée au comptoir par l'employé (Idempotency-Key : rejouer ne compte pas deux fois).
export const POST = counterHandler(z.object({ cardToken: cardTokenSchema, offerId: z.uuid() }), async (ctx, input) => {
  const result = await useOffer({ merchantId: ctx.merchantId, staffId: ctx.staff.id, idempotencyKey: ctx.idempotencyKey ?? "" }, input);
  return json(result, result.replay ? 200 : 201);
});
