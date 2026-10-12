import { after } from "next/server";
import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { getProgram, updateProgram } from "@/lib/dashboard/program";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Couleur #RRGGBB attendue");
const changesSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    goal: z.number().int().min(2).max(1000), // nouvelles cartes seulement
    pointsPerUnit: z.string().regex(/^\d{1,4}(\.\d{1,2})?$/),
    welcomeStamps: z.number().int().min(0).max(10),
    cooldownMinutes: z.number().int().min(0).max(1440),
    maxPerDay: z.number().int().min(1).max(50),
    rewardLabel: z.string().trim().min(2).max(60),
    design: z.object({ bg: color, fg: color, label: color, rulesText: z.string().max(500) }).partial(),
  })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, "Aucune modification");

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
