import { z } from "zod";
import { PKPASS_CONTENT_TYPE } from "@/lib/wallet/apple";
import { appleIds, appleRoute, status } from "@/lib/wallet/apple-route";
import { authorizeApplePass, latestApplePass } from "@/lib/wallet/apple-service";

const params = z.object({ passTypeId: appleIds.passTypeId, serial: appleIds.serial });

// Dernière version de la carte ; 304 si l'iPhone a déjà la version courante (à la seconde près).
export const GET = appleRoute(params, async (request, p) => {
  const auth = await authorizeApplePass(p.passTypeId, p.serial, request.headers.get("authorization"));
  if (!auth) return status(401);
  const { buffer, updatedAt } = await latestApplePass(auth);
  const modifiedSeconds = Math.floor(updatedAt.getTime() / 1000);
  const ifModifiedSince = Date.parse(request.headers.get("if-modified-since") ?? "");
  if (!Number.isNaN(ifModifiedSince) && Math.floor(ifModifiedSince / 1000) >= modifiedSeconds) return status(304);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": PKPASS_CONTENT_TYPE,
      "Last-Modified": new Date(modifiedSeconds * 1000).toUTCString(),
      "Cache-Control": "no-store",
    },
  });
});
