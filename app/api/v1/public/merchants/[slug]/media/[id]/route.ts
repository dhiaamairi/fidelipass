import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { slugSchema } from "@/lib/api/schemas";
import { getPublicMedia } from "@/lib/dashboard/media";

// Logo ou bannière d'un commerce (images de marque, aucune donnée personnelle). Une image envoyée
// ne change jamais : un nouvel envoi crée un nouvel identifiant, d'où le cache d'un an.
export const GET = publicHandler(z.object({ slug: slugSchema, id: z.uuid() }), async (_ctx, input) => {
  const image = await getPublicMedia(input.slug, input.id);
  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": image.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      ETag: `"${image.sha256}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
});
