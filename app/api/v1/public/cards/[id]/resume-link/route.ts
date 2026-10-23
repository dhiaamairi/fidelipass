import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { cardResumeLink } from "@/lib/loyalty/card-app";

// Jeton de reprise à placer après le « # » de l'adresse, juste avant « Sur l'écran d'accueil » (iPhone).
export const POST = publicHandler(
  z.object({ id: z.uuid() }),
  async (ctx, input) => cardResumeLink(ctx.customer, input.id),
  { requireCustomer: true, rateLimit: { scope: "card-resume", limit: 30, windowSeconds: 60 } },
);
