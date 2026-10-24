import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { giftAmountSchema } from "@/lib/api/schemas";
import { cancelGiftCard, getGiftCardsOverview, updateGiftCardSettings } from "@/lib/loyalty/gift-cards";
import { GIFT_MAX_PRESETS, GIFT_VALIDITY } from "@/lib/loyalty/gift-code";

// Cartes cadeaux (offre Pro pour activer la vente ; annuler une carte est toujours possible).
export const GET = dashboardHandler(z.object({}), async (ctx) => getGiftCardsOverview(ctx.merchantId), { permission: "gift_cards:read" });

export const PUT = dashboardHandler(
  z.object({
    enabled: z.boolean(),
    validityMonths: z.int().min(GIFT_VALIDITY.min).max(GIFT_VALIDITY.max),
    presets: z.array(giftAmountSchema).min(1).max(GIFT_MAX_PRESETS),
  }),
  async (ctx, input) => updateGiftCardSettings(ctx.merchantId, ctx.userId, input),
  { permission: "gift_cards:manage" },
);

export const PATCH = dashboardHandler(
  z.object({ id: z.uuid(), canceled: z.literal(true) }),
  async (ctx, input) => cancelGiftCard(ctx.merchantId, ctx.userId, input.id),
  { permission: "gift_cards:manage", allowWhenInactive: true },
);
