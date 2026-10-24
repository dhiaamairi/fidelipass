import { after } from "next/server";
import { z } from "zod";
import { adminHandler } from "@/lib/api/handlers";
import { retryOutboxEvent } from "@/lib/admin/platform";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

// Nouvel essai d'un événement de l'outbox en échec (pas les SMS ni les e-mails, déjà effacés).
export const POST = adminHandler(z.object({ id: z.number().int().positive(), merchantId: z.uuid() }), async (ctx, input) => {
  const result = await retryOutboxEvent({ userId: ctx.userId }, input.merchantId, input.id);
  after(dispatchOutboxSoon);
  return result;
});
