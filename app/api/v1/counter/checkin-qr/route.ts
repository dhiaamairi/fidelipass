import { z } from "zod";
import { counterHandler } from "@/lib/api/handlers";
import { currentCounterQr } from "@/lib/counter/checkin";

// QR que la tablette affiche pour ses clients : il change toutes les 30 s (offre Pro).
export const GET = counterHandler(z.object({}), async (ctx) => currentCounterQr(ctx.merchantId, ctx.storeId));
