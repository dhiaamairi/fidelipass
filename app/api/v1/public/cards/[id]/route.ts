import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { getCustomerCard } from "@/lib/loyalty/public";

// Carte web : uniquement la carte du client du cookie (toute autre → CARD_NOT_FOUND).
export const GET = publicHandler(
  z.object({ id: z.uuid() }),
  async (ctx, input) => getCustomerCard(ctx.customer, input.id, ctx.locale),
  { requireCustomer: true },
);
