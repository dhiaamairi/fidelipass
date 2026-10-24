import { z } from "zod";
import { counterHandler } from "@/lib/api/handlers";
import { cardTokenSchema } from "@/lib/api/schemas";
import { getCounterCard } from "@/lib/loyalty/cards";

const schema = z.object({ cardToken: cardTokenSchema });

// Fiche après un scan : prénom, solde, objectif, récompense, 5 dernières opérations.
export const GET = counterHandler(schema, async (ctx, input) => getCounterCard(ctx.merchantId, input.cardToken, ctx.locale));
