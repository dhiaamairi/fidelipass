import { after } from "next/server";
import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { cardDesignSchema } from "@/lib/card-design/schema";
import { getProgram, updateProgram } from "@/lib/dashboard/program";
import { bonusRulesSchema } from "@/lib/loyalty/bonus";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";
import { validationKey } from "@/lib/api/errors";

const changesSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    goal: z.number().int().min(2).max(1000), // nouvelles cartes seulement
    // 0 point par euro : des passages enregistrés sans rien gagner.
    pointsPerUnit: z
      .string()
      .regex(/^\d{1,4}(\.\d{1,2})?$/)
      .refine((value) => Number(value) > 0, validationKey("pointsPositive")),
    welcomeStamps: z.number().int().min(0).max(10),
    // Options du commerçant (coupées par défaut) : parrainage et montant au comptoir (tampons).
    referralEnabled: z.boolean(),
    referralBonus: z.number().int().min(1).max(100),
    askAmount: z.boolean(),
    cooldownMinutes: z.number().int().min(0).max(1440),
    maxPerDay: z.number().int().min(1).max(50),
    rewardLabel: z.string().trim().min(2).max(60),
    design: cardDesignSchema, // design complet (lib/card-design) : l'éditeur envoie toujours tout
    bonusRules: bonusRulesSchema, // liste complète, 10 règles au plus
  })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, validationKey("noChanges"));

export const GET = dashboardHandler(z.object({}), async (ctx) => getProgram(ctx.merchantId), { permission: "program:read" });

export const PATCH = dashboardHandler(
  changesSchema,
  async (ctx, input) => {
    const program = await updateProgram(ctx.merchantId, input, ctx.userId);
    after(dispatchOutboxSoon);
    return program;
  },
  { permission: "program:update" },
);
