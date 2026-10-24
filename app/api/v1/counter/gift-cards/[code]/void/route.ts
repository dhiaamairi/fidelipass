import { z } from "zod";
import { counterHandler } from "@/lib/api/handlers";
import { giftCodeSchema } from "@/lib/api/schemas";
import { voidGiftOperation } from "@/lib/loyalty/gift-cards";
import { counterActor } from "@/lib/loyalty/transactions";

// Annulation d'une vente ou d'un débit : nouvelle ligne « void » dans le journal, jamais de modification.
export const POST = counterHandler(z.object({ code: giftCodeSchema, operationId: z.uuid() }), async (ctx, input) =>
  voidGiftOperation(counterActor(ctx), input),
);
