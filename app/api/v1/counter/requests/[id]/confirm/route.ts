import { after } from "next/server";
import { z } from "zod";
import { counterHandler, json } from "@/lib/api/handlers";
import { amountSchema } from "@/lib/api/schemas";
import { confirmCheckin } from "@/lib/counter/checkin";
import { counterActor } from "@/lib/loyalty/transactions";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

const schema = z.object({ id: z.uuid(), amount: amountSchema.optional() });

// Validation d'une demande : tampon (ou points avec le montant) comme un scan de la carte.
export const POST = counterHandler(schema, async (ctx, input) => {
  const result = await confirmCheckin({ ...counterActor(ctx), staff: ctx.staff }, input.id, input.amount);
  if (!result.replay) after(dispatchOutboxSoon);
  return json(result, result.replay ? 200 : 201);
});
