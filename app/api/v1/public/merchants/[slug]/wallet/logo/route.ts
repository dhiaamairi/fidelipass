import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { slugSchema } from "@/lib/api/schemas";
import { publicLogoPng } from "@/lib/wallet/card-images";

// Logo carré du programme (Google Wallet, icône de la carte installée) : logo envoyé dans
// l'éditeur, sinon initiale du commerce, sur la couleur de la carte.
export const GET = publicHandler(
  z.object({ slug: slugSchema, v: z.string().regex(/^[0-9a-f]{8}$/) }),
  async (_ctx, input) => {
    const { png, current } = await publicLogoPng(input.slug, input.v);
    return new Response(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": current ? "public, max-age=31536000, immutable" : "public, max-age=60",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
  { rateLimit: { scope: "wallet-image", limit: 300, windowSeconds: 60 } },
);
