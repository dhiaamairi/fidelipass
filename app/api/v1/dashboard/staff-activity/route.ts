import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { staffActivity } from "@/lib/dashboard/team";

const schema = z.object({ days: z.coerce.number().int().min(1).max(90).default(7) });

// Tampons donnés par employé, alerte au-delà de 3 × la moyenne de l'équipe.
export const GET = dashboardHandler(schema, async (ctx, input) => staffActivity(ctx.merchantId, input.days), {
  permission: "stats:read",
});
