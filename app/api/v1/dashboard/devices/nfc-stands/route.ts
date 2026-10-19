import { z } from "zod";
import { dashboardHandler, json } from "@/lib/api/handlers";
import { createNfcStand } from "@/lib/counter/nfc";

// Présentoir NFC (offre Pro) : renvoie le chemin à écrire sur l'autocollant, lisible par tout
// téléphone (iPhone : lecture native du lien ; Android : lien natif ou Web NFC).
export const POST = dashboardHandler(
  z.object({ storeId: z.uuid(), label: z.string().trim().min(1).max(60).optional() }),
  async (ctx, input) => json(await createNfcStand(ctx.merchantId, input, ctx.userId), 201),
  { permission: "devices:manage" },
);
