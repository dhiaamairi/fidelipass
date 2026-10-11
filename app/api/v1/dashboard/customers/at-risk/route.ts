import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { listAtRiskCustomers } from "@/lib/dashboard/customers";

const schema = z.object({ days: z.coerce.number().int().min(7).max(365).default(30) });

// Clients absents depuis 30 jours (par défaut), à relancer.
export const GET = dashboardHandler(schema, async (ctx, input) => listAtRiskCustomers(ctx.merchantId, input.days), {
  permission: "customers:read",
});
