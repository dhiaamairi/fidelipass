import { z } from "zod";
import { counterHandler } from "@/lib/api/handlers";
import { rejectCheckin } from "@/lib/counter/checkin";

// Refus d'une demande (personne au comptoir, client inconnu…) : rien n'est ajouté à la carte.
export const POST = counterHandler(z.object({ id: z.uuid() }), async (ctx, input) =>
  rejectCheckin({ merchantId: ctx.merchantId, storeId: ctx.storeId, staffId: ctx.staff.id }, input.id),
);
