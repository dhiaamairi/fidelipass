import { z } from "zod";
import { validationKey } from "@/lib/api/errors";
import { adminHandler } from "@/lib/api/handlers";
import { setMerchantSuspended, setMerchantTrialEnd } from "@/lib/admin/platform";

// Action de l'administrateur sur un commerce : fin d'essai et/ou blocage.
export const PATCH = adminHandler(
  z
    .object({
      id: z.uuid(),
      trialEndsAt: z.iso.datetime({ offset: true }).optional(),
      suspended: z.boolean().optional(),
    })
    .refine((v) => v.trialEndsAt !== undefined || v.suspended !== undefined, validationKey("noChanges")),
  async (ctx, input) => {
    const actor = { userId: ctx.userId };
    const result: { trialEndsAt?: Date; suspended?: boolean } = {};
    if (input.trialEndsAt) Object.assign(result, await setMerchantTrialEnd(actor, input.id, new Date(input.trialEndsAt)));
    if (input.suspended !== undefined) Object.assign(result, await setMerchantSuspended(actor, input.id, input.suspended));
    return result;
  },
);
