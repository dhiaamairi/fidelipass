import { z } from "zod";
import { validationKey } from "@/lib/api/errors";
import { dashboardHandler } from "@/lib/api/handlers";
import { getReviewSettings, isGoogleReviewUrl, setReviewUrl } from "@/lib/dashboard/reviews";

// Lien d'avis Google du commerce (offre Pro pour le poser, toujours possible de le retirer).
export const GET = dashboardHandler(z.object({}), async (ctx) => getReviewSettings(ctx.merchantId), { permission: "program:read" });

export const PUT = dashboardHandler(
  z.object({
    url: z.string().trim().max(500).refine(isGoogleReviewUrl, validationKey("googleReviewUrl")).nullable(),
  }),
  async (ctx, input) => setReviewUrl(ctx.merchantId, ctx.userId, input.url),
  { permission: "merchant:update" },
);
