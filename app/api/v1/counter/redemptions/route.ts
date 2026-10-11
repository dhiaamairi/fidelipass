import { after } from "next/server";
import { z } from "zod";
import { counterHandler, json } from "@/lib/api/handlers";
import { cardTokenSchema, counterMethodSchema } from "@/lib/api/schemas";
import { counterActor, redeem } from "@/lib/loyalty/transactions";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

const schema = z.object({ cardToken: cardTokenSchema, method: counterMethodSchema });

// SPEC §5.2 : utilisation de la récompense, toujours validée par l'employé.
export const POST = counterHandler(schema, async (ctx, input) => {
  const result = await redeem(counterActor(ctx), input);
  if (!result.replay) after(dispatchOutboxSoon);
  return json(result, result.replay ? 200 : 201);
});
