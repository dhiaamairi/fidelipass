import { z } from "zod";
import { counterHandler } from "@/lib/api/handlers";
import { listCheckinRequests } from "@/lib/counter/checkin";

// Demandes de tampon en attente dans la boutique de la tablette (lue toutes les quelques secondes).
export const GET = counterHandler(z.object({}), async (ctx) => listCheckinRequests(ctx.merchantId, ctx.storeId));
