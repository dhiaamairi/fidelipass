import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { withCustomerCookie } from "@/lib/auth/customer";
import { resumeCardSession } from "@/lib/loyalty/card-app";

// Première ouverture depuis l'écran d'accueil (cookies séparés de Safari) : le jeton de reprise
// redonne le cookie fp_customer pour cette carte.
export const POST = publicHandler(
  z.object({ id: z.uuid(), token: z.string().min(1).max(1000) }),
  async (_ctx, input) => withCustomerCookie(await resumeCardSession(input.id, input.token), { cardId: input.id }),
  { rateLimit: { scope: "card-resume", limit: 20, windowSeconds: 60 } },
);
