import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { HISTORY_TYPES, listTransactions } from "@/lib/dashboard/history";

const schema = z.object({
  store: z.uuid().optional(),
  staff: z.uuid().optional(),
  type: z.enum(HISTORY_TYPES).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

// Historique de toutes les opérations (plus récentes d'abord), filtrable par boutique, employé et type.
export const GET = dashboardHandler(
  schema,
  async (ctx, input) => listTransactions(ctx.merchantId, { storeId: input.store, staffId: input.staff, type: input.type, cursor: input.cursor, limit: input.limit }),
  { permission: "stats:read" },
);
