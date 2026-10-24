import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { slugSchema } from "@/lib/api/schemas";
import { getPublicMerchant } from "@/lib/loyalty/public";

// Page d'inscription : nom, logo, couleurs, récompense.
export const GET = publicHandler(z.object({ slug: slugSchema }), async (ctx, input) => getPublicMerchant(input.slug, ctx.locale));
