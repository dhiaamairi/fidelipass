import { after } from "next/server";
import { z } from "zod";
import { counterHandler } from "@/lib/api/handlers";
import { amountSchema, cardTokenSchema, counterMethodSchema } from "@/lib/api/schemas";
import { syncOfflineOperations } from "@/lib/counter/checkin";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

// Opérations faites hors ligne (50 au plus) : chacune porte sa propre clé d'idempotence, l'en-tête
// Idempotency-Key du lot n'a donc pas de sens. Seuls les tampons et les points peuvent attendre.
const schema = z.object({
  operations: z
    .array(
      z.object({
        idempotencyKey: z.uuid().transform((key) => key.toLowerCase()),
        cardToken: cardTokenSchema,
        amount: amountSchema.optional(),
        method: counterMethodSchema,
      }),
    )
    .min(1)
    .max(50),
});

export const POST = counterHandler(
  schema,
  async (ctx, input) => {
    const result = await syncOfflineOperations(
      { merchantId: ctx.merchantId, storeId: ctx.storeId, deviceId: ctx.device.id, staff: { id: ctx.staff.id, role: ctx.staff.role } },
      input.operations,
    );
    if (result.results.some((r) => r.status === "accepted")) after(dispatchOutboxSoon);
    return result;
  },
  { idempotency: "none" },
);
