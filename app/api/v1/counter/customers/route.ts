import { z } from "zod";
import { counterHandler } from "@/lib/api/handlers";
import { findCardByPhone } from "@/lib/loyalty/cards";

const schema = z.object({ phone: z.string().trim().min(6).max(32) });

// Recherche exacte par téléphone (client sans son téléphone) : prénom + cardToken, jamais le numéro.
export const GET = counterHandler(schema, async (ctx, input) => findCardByPhone(ctx.merchantId, input.phone));
