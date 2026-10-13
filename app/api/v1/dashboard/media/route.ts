import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { uploadMedia } from "@/lib/dashboard/media";

// Logo, bannière ou photo de fond de la carte, déjà recadré et réduit par le navigateur, en base64 dans le JSON.
const uploadSchema = z.object({
  kind: z.enum(["logo", "banner", "backdrop"]),
  data: z.string().min(1).max(1_400_000).regex(/^[A-Za-z0-9+/]+=*$/, "Image en base64 attendue"),
});

export const POST = dashboardHandler(uploadSchema, (ctx, input) => uploadMedia(ctx.merchantId, ctx.userId, input), { permission: "program:update" });
