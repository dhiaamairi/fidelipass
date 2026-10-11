import { z } from "zod";
import { appleIds, appleRoute, status } from "@/lib/wallet/apple-route";
import { authorizeApplePass, registerAppleDevice, unregisterAppleDevice } from "@/lib/wallet/apple-service";

const params = z.object({
  deviceLibraryId: appleIds.deviceLibraryId,
  passTypeId: appleIds.passTypeId,
  serial: appleIds.serial,
});
const body = z.object({ pushToken: appleIds.pushToken });

// Un iPhone s'abonne aux mises à jour de la carte : 201 créé, 200 existant, 401 mauvais jeton.
export const POST = appleRoute(params, async (request, p) => {
  const auth = await authorizeApplePass(p.passTypeId, p.serial, request.headers.get("authorization"));
  if (!auth) return status(401);
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return status(400);
  return status((await registerAppleDevice(auth, p.deviceLibraryId, parsed.data.pushToken)) === "created" ? 201 : 200);
});

// La carte a été retirée du téléphone.
export const DELETE = appleRoute(params, async (request, p) => {
  const auth = await authorizeApplePass(p.passTypeId, p.serial, request.headers.get("authorization"));
  if (!auth) return status(401);
  await unregisterAppleDevice(auth, p.deviceLibraryId);
  return status(200);
});
