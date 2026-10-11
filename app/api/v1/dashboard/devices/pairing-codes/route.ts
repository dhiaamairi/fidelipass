import { z } from "zod";
import { dashboardHandler, json } from "@/lib/api/handlers";
import { createPairingCode } from "@/lib/dashboard/team";

// Code d'appairage d'une tablette : 8 caractères, 10 minutes, montré une seule fois.
export const POST = dashboardHandler(
  z.object({ storeId: z.uuid() }),
  async (ctx, input) => json(await createPairingCode(ctx.merchantId, input.storeId, ctx.userId), 201),
  { permission: "devices:manage" },
);
