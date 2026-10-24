import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { customerEmailSchema } from "@/lib/api/schemas";
import { setCustomerEmail } from "@/lib/loyalty/card-app";

// E-mail du client du cookie : donné (messages de la carte, code de récupération) ou retiré (null).
export const POST = publicHandler(
  z.object({ email: customerEmailSchema.nullable() }),
  async (ctx, input) => setCustomerEmail(ctx.customer, input.email),
  { requireCustomer: true, rateLimit: { scope: "customer-email", limit: 20, windowSeconds: 3600 } },
);
