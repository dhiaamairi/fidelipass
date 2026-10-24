import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { listCustomers } from "@/lib/dashboard/customers";
import { SEGMENTS } from "@/lib/dashboard/segments";

const schema = z.object({
  segment: z.enum(SEGMENTS).default("all"), // groupes : offre Pro
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// Liste paginée par curseur (plus récents d'abord), filtrable par groupe. La recherche est dans
// customers/search (POST).
export const GET = dashboardHandler(schema, async (ctx, input) => listCustomers(ctx.merchantId, input), {
  permission: "customers:read",
});
