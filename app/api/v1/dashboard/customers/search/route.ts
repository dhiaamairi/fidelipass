import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { listCustomers } from "@/lib/dashboard/customers";

const schema = z.object({
  search: z.string().trim().min(1).max(60),
  cursor: z.string().max(200).optional(),
  limit: z.number().int().min(1).max(100).default(20),
});

// Recherche par prénom ou téléphone. POST et non GET : un prénom ou un numéro dans l'URL finirait
// dans les journaux de requêtes (Vercel), CLAUDE.md règle 9. C'est une lecture : jamais bloquée
// par un abonnement inactif.
export const POST = dashboardHandler(schema, async (ctx, input) => listCustomers(ctx.merchantId, input), {
  permission: "customers:read",
  allowWhenInactive: true,
});
