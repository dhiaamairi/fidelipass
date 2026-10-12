import { z } from "zod";
import { counterHandler } from "@/lib/api/handlers";
import { phoneInputSchema } from "@/lib/api/schemas";
import { findCardByPhone } from "@/lib/loyalty/cards";

const schema = z.object({ phone: phoneInputSchema });

// Recherche exacte par téléphone (client sans son téléphone) : prénom + cardToken, jamais le numéro.
// POST et non GET : un numéro dans l'URL finirait dans les journaux de requêtes (Vercel), CLAUDE.md règle 9.
export const POST = counterHandler(schema, async (ctx, input) => findCardByPhone(ctx.merchantId, input.phone), {
  idempotency: "none",
});
