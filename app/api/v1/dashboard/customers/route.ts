import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { listCustomers } from "@/lib/dashboard/customers";

const schema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Liste paginée par curseur (plus récents d'abord). La recherche est dans customers/search (POST).
export const GET = dashboardHandler(schema, async (ctx, input) => listCustomers(ctx.merchantId, input), {
  permission: "customers:read",
});
