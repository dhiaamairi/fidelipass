import { z } from "zod";
import { json, publicHandler } from "@/lib/api/handlers";
import { activateDevice } from "@/lib/auth/device";

const schema = z.object({
  pairingCode: z.string().trim().min(4).max(32),
  label: z.string().trim().min(1).max(60).optional(),
});

// SPEC §6.1 : pas d'appareil encore, donc pas de counterHandler. Le jeton n'est renvoyé qu'une fois.
export const POST = publicHandler(schema, async (_ctx, input) => json(await activateDevice(input), 201), {
  rateLimit: { scope: "activate", limit: 10, windowSeconds: 3600 },
});
