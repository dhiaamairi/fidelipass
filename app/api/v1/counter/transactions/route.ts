import { after } from "next/server";
import { z } from "zod";
import { counterHandler, json } from "@/lib/api/handlers";
import { amountSchema, cardTokenSchema, counterMethodSchema } from "@/lib/api/schemas";
import { counterActor, earn } from "@/lib/loyalty/transactions";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

const schema = z.object({
  cardToken: cardTokenSchema,
  amount: amountSchema.optional(),
  method: counterMethodSchema,
});

// SPEC §5.1 : ajout de tampons ou de points.
export const POST = counterHandler(schema, async (ctx, input) => {
  const result = await earn(counterActor(ctx), input);
  if (!result.replay) after(dispatchOutboxSoon);
  return json(result, result.replay ? 200 : 201);
});
