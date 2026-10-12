import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { slugSchema } from "@/lib/api/schemas";
import { publicStripPng } from "@/lib/wallet/card-images";

// Bannière Google Wallet d'une carte (heroImage) : dépend seulement du design, du solde et de
// l'objectif, jamais du client. Google la lit une fois par adresse ; `v` change avec le design.
const schema = z.object({
  slug: slugSchema,
  b: z.coerce.number().int().min(0).max(1000),
  g: z.coerce.number().int().min(1).max(1000),
  v: z.string().regex(/^[0-9a-f]{8}$/),
});

export const GET = publicHandler(
  schema,
  async (_ctx, input) => {
    const { png, current } = await publicStripPng(input.slug, { balance: input.b, goal: input.g, version: input.v });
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
