import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { exportCustomersCsv } from "@/lib/dashboard/customers";

// Export CSV des clients (propriétaire uniquement, tracé dans l'audit).
export const GET = dashboardHandler(
  z.object({}),
  async (ctx) =>
    new Response(await exportCustomersCsv(ctx.merchantId, ctx.userId), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="clients.csv"',
        "Cache-Control": "no-store",
      },
    }),
  { permission: "customers:export" },
);
