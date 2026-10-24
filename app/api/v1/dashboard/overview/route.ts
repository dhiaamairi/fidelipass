import { z } from "zod";
import { ApiError, validationKey } from "@/lib/api/errors";
import { dashboardHandler } from "@/lib/api/handlers";
import { hasFeature } from "@/lib/billing/plans";
import { getOverview } from "@/lib/dashboard/overview";

const DAY_MS = 86_400_000;
const schema = z.object({ from: z.iso.datetime({ offset: true }).optional(), to: z.iso.datetime({ offset: true }).optional() });

// Chiffres clés : par défaut, les 7 derniers jours. Chiffre d'affaires et panier moyen : offre Pro
// (null sinon ; le tableau de bord montre ce qu'apporte Pro).
export const GET = dashboardHandler(
  schema,
  async (ctx, input) => {
    const to = input.to ? new Date(input.to) : new Date();
    const from = input.from ? new Date(input.from) : new Date(to.getTime() - 7 * DAY_MS);
    if (from >= to || to.getTime() - from.getTime() > 366 * DAY_MS) {
      throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "from", message: validationKey("periodTooLong") }] });
    }
    const overview = await getOverview(ctx.merchantId, { from, to });
    return (await hasFeature(ctx.merchantId, "revenue")) ? overview : { ...overview, revenue: null };
  },
  { permission: "stats:read" },
);
