import { after } from "next/server";
import { z } from "zod";
import { dashboardHandler, json } from "@/lib/api/handlers";
import { adjustCustomer } from "@/lib/dashboard/customers";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";
import { validationKey } from "@/lib/api/errors";

const schema = z.object({
  id: z.uuid(),
  delta: z
    .number()
    .int()
    .min(-1000)
    .max(1000)
    .refine((value) => value !== 0, validationKey("adjustmentZero")),
  reason: z.string().trim().min(5, validationKey("adjustmentReason")).max(200),
});

// Correction manuelle du solde (SPEC §5.4), raison obligatoire, tracée dans l'audit.
export const POST = dashboardHandler(
  schema,
  async (ctx, input) => {
    const result = await adjustCustomer(
      ctx.merchantId,
      input.id,
      { delta: input.delta, reason: input.reason },
      { userId: ctx.userId, idempotencyKey: ctx.idempotencyKey },
    );
    if (!result.replay) after(dispatchOutboxSoon);
    return json(result, result.replay ? 200 : 201);
  },
  { permission: "customers:adjust" },
);
