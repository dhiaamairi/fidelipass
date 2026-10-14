import { z } from "zod";
import { json, publicHandler } from "@/lib/api/handlers";
import { createCheckin } from "@/lib/counter/checkin";

// Le client a scanné le QR du comptoir : sa demande de tampon part vers la tablette.
// Sans carte (pas de cookie) : 401, la page propose l'inscription.
export const POST = publicHandler(
  z.object({ token: z.string().trim().min(10).max(120) }),
  async (ctx, input) => json(await createCheckin(ctx.customer, input.token), 201),
  { requireCustomer: true, rateLimit: { scope: "checkin", limit: 20, windowSeconds: 60 } },
);
