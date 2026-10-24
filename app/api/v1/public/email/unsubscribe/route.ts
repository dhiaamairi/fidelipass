import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { unsubscribeCustomerEmail } from "@/lib/loyalty/card-app";

// « Ne plus recevoir d'e-mails » (lien en bas de chaque e-mail, jeton après le « # » de la page).
export const POST = publicHandler(
  z.object({ token: z.string().min(1).max(1000) }),
  async (_ctx, input) => unsubscribeCustomerEmail(input.token),
  { rateLimit: { scope: "email-unsubscribe", limit: 30, windowSeconds: 3600 } },
);
