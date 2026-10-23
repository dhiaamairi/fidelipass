import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { cardManifest } from "@/lib/loyalty/card-app";

// Manifeste de la carte web (installation sur l'écran d'accueil). Lu avec le cookie du client
// (<link rel="manifest" crossorigin="use-credentials">) : il porte le jeton de reprise.
export const GET = publicHandler(
  z.object({ id: z.uuid() }),
  async (ctx, input) =>
    new Response(JSON.stringify(await cardManifest(ctx.customer, input.id, ctx.locale)), {
      headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "private, no-store" },
    }),
  { requireCustomer: true },
);
