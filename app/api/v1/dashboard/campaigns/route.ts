import { after } from "next/server";
import { z } from "zod";
import { dashboardHandler, json } from "@/lib/api/handlers";
import { campaignOverview, sendCampaign } from "@/lib/dashboard/campaigns";
import { SEGMENTS } from "@/lib/dashboard/segments";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

// Message affiché sur la carte (écran verrouillé, dos de la carte Apple, notification Google).
// {prenom}, {solde}, {reste}… sont remplacés carte par carte (lib/messaging/tokens.ts).
const sendSchema = z.object({
  segment: z.enum(SEGMENTS),
  header: z.string().trim().min(2).max(40),
  body: z.string().trim().min(2).max(160),
});

// Quota de la semaine, taille des groupes et dernières campagnes (avec les clients revenus).
export const GET = dashboardHandler(z.object({}), async (ctx) => campaignOverview(ctx.merchantId), { permission: "campaigns:send" });

// Envoi immédiat, 2 par semaine au plus (409 CAMPAIGN_QUOTA_REACHED avec retryAfter). Offre Pro
// (403 PLAN_UPGRADE_REQUIRED).
export const POST = dashboardHandler(
  sendSchema,
  async (ctx, input) => {
    const result = await sendCampaign(ctx.merchantId, ctx.userId, input);
    after(dispatchOutboxSoon);
    return json(result, 201);
  },
  { permission: "campaigns:send" },
);
