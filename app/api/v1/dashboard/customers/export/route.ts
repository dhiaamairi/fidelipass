import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { exportCustomersCsv } from "@/lib/dashboard/customers";
import { translator } from "@/lib/i18n/catalog";

// Export CSV des clients (propriétaire uniquement, tracé dans l'audit).
export const GET = dashboardHandler(
  z.object({}),
  async (ctx) =>
    new Response(await exportCustomersCsv(ctx.merchantId, ctx.userId, ctx.locale), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${translator(ctx.locale, "dashboard")("customers.csv.filename")}"`,
        "Cache-Control": "no-store",
      },
    }),
  { permission: "customers:export" },
);
