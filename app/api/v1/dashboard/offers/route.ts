import { z } from "zod";
import { dashboardHandler, json } from "@/lib/api/handlers";
import { createOffer, listOffers, stopOffer } from "@/lib/loyalty/offers";

// Offres limitées (offre Pro pour en créer ; les arrêter est toujours possible).
export const GET = dashboardHandler(z.object({}), async (ctx) => listOffers(ctx.merchantId), { permission: "program:read" });

export const POST = dashboardHandler(
  z.object({
    title: z.string().trim().min(2).max(60),
    details: z.string().trim().max(200).nullable().optional(),
    startsAt: z.iso.datetime({ offset: true }).optional(),
    endsAt: z.iso.datetime({ offset: true }),
    oncePerCustomer: z.boolean().default(true),
  }),
  async (ctx, input) =>
    json(
      await createOffer(ctx.merchantId, ctx.userId, {
        title: input.title,
        details: input.details || null,
        startsAt: input.startsAt ? new Date(input.startsAt) : undefined,
        endsAt: new Date(input.endsAt),
        oncePerCustomer: input.oncePerCustomer,
      }),
      201,
    ),
  { permission: "program:update" },
);

export const PATCH = dashboardHandler(
  z.object({ id: z.uuid(), stopped: z.literal(true) }),
  async (ctx, input) => stopOffer(ctx.merchantId, ctx.userId, input.id),
  { permission: "program:update", allowWhenInactive: true },
);
