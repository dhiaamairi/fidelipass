import { z } from "zod";
import { counterHandler, json } from "@/lib/api/handlers";
import { giftAmountSchema, giftCodeSchema } from "@/lib/api/schemas";
import { redeemGiftCard } from "@/lib/loyalty/gift-cards";
import { counterActor } from "@/lib/loyalty/transactions";

// Débit d'un montant sur une carte cadeau (au plus son solde ; jamais hors ligne).
export const POST = counterHandler(z.object({ code: giftCodeSchema, amountCents: giftAmountSchema }), async (ctx, input) => {
  const result = await redeemGiftCard(counterActor(ctx), input);
  return json(result, result.replay ? 200 : 201);
});
