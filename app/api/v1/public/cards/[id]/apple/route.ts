import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { PKPASS_CONTENT_TYPE } from "@/lib/wallet/apple";
import { customerApplePass } from "@/lib/wallet/apple-service";

// Téléchargement de la carte Apple Wallet par son propriétaire (cookie obligatoire).
export const GET = publicHandler(
  z.object({ id: z.uuid() }),
  async (ctx, input) =>
    new Response(new Uint8Array(await customerApplePass(ctx.customer, input.id)), {
      headers: {
        "Content-Type": PKPASS_CONTENT_TYPE,
        "Content-Disposition": 'attachment; filename="carte-fidelite.pkpass"',
        "Cache-Control": "no-store",
      },
    }),
  { requireCustomer: true },
);
