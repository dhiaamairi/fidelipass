import { after } from "next/server";
import { z } from "zod";
import { counterHandler } from "@/lib/api/handlers";
import { counterActor, voidTransaction } from "@/lib/loyalty/transactions";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

const schema = z.object({ id: z.uuid() });

// SPEC §5.3 : annulation (la ligne reste, voided_at/voided_by renseignés).
export const POST = counterHandler(schema, async (ctx, input) => {
  const result = await voidTransaction(counterActor(ctx), { transactionId: input.id });
  if (!result.replay) after(dispatchOutboxSoon);
  return result;
});
