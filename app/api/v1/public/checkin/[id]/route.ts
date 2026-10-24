import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { checkinStatus } from "@/lib/counter/checkin";

// Suivi de sa demande par le client (en attente, validée avec le nouveau solde, refusée, expirée).
export const GET = publicHandler(z.object({ id: z.uuid() }), async (ctx, input) => checkinStatus(ctx.customer, input.id), { requireCustomer: true });
