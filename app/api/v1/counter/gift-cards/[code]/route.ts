import { z } from "zod";
import { counterHandler } from "@/lib/api/handlers";
import { giftCodeSchema } from "@/lib/api/schemas";
import { getCounterGiftCard } from "@/lib/loyalty/gift-cards";

// Fiche d'une carte cadeau scannée (« fg:<code> ») ou saisie : solde, fin de validité, opérations.
export const GET = counterHandler(z.object({ code: giftCodeSchema }), async (ctx, input) => getCounterGiftCard(ctx.merchantId, input.code));
