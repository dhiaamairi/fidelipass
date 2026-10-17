import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { automationsChangesSchema } from "@/lib/automations/settings";
import { getAutomations, updateAutomations } from "@/lib/automations/store";

// Messages automatiques : réglages complets, offre en vigueur et messages verrouillés (Pro).
export const GET = dashboardHandler(z.object({}), async (ctx) => getAutomations(ctx.merchantId, ctx.locale), { permission: "program:read" });

// Un ou plusieurs messages (marche/arrêt, titre, texte ; délai de la relance). Un message Pro
// modifié sans l'offre Pro : 403 PLAN_UPGRADE_REQUIRED.
export const PATCH = dashboardHandler(automationsChangesSchema, async (ctx, input) => updateAutomations(ctx.merchantId, ctx.userId, input, ctx.locale), {
  permission: "automations:manage",
});
