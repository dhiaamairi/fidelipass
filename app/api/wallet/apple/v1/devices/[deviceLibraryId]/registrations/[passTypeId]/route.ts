import { z } from "zod";
import { appleIds, appleRoute, status } from "@/lib/wallet/apple-route";
import { listUpdatedPasses } from "@/lib/wallet/apple-service";

const params = z.object({ deviceLibraryId: appleIds.deviceLibraryId, passTypeId: appleIds.passTypeId });

// Cartes de cet iPhone modifiées depuis la dernière synchronisation (Apple n'envoie pas de jeton ici).
export const GET = appleRoute(params, async (request, p) => {
  const since = new URL(request.url).searchParams.get("passesUpdatedSince");
  const updated = await listUpdatedPasses(p.deviceLibraryId, p.passTypeId, since);
  if (!updated) return status(204);
  return Response.json(updated, { headers: { "Cache-Control": "no-store" } });
});
