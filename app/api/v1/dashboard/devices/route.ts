import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { listDevices, updateDevice } from "@/lib/dashboard/team";

export const GET = dashboardHandler(z.object({}), async (ctx) => listDevices(ctx.merchantId), { permission: "devices:manage" });

// Renommer ou révoquer une tablette (révocation : ses sessions employé sont supprimées).
export const PATCH = dashboardHandler(
  z.object({ id: z.uuid(), label: z.string().trim().min(1).max(60).optional(), revoked: z.literal(true).optional() }),
  async (ctx, input) => updateDevice(ctx.merchantId, input, ctx.userId),
  { permission: "devices:manage" },
);
