import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { assertFeature } from "@/lib/billing/plans";
import { listAlerts } from "@/lib/dashboard/alerts";

// Alertes de sécurité des 7 derniers jours (dossier initial §16). Offre Pro.
export const GET = dashboardHandler(
  z.object({}),
  async (ctx) => {
    await assertFeature(ctx.merchantId, "alerts");
    return listAlerts(ctx.merchantId);
  },
  { permission: "alerts:read" },
);
