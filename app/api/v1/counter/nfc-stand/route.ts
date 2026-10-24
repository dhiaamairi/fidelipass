import { z } from "zod";
import { counterHandler, json } from "@/lib/api/handlers";
import { counterNfcStand, ensureCounterNfcStand } from "@/lib/counter/nfc";

// Présentoir NFC de la boutique de la tablette (offre Pro), dans la fenêtre du QR client :
// lien à écrire sur l'autocollant, ou null tant qu'aucun présentoir n'a été créé.
export const GET = counterHandler(z.object({}), async (ctx) => counterNfcStand(ctx.merchantId, ctx.storeId));

// Crée le présentoir s'il n'existe pas encore (rejouable : renvoie celui qui existe).
export const POST = counterHandler(z.object({}), async (ctx) =>
  json(await ensureCounterNfcStand({ merchantId: ctx.merchantId, storeId: ctx.storeId, staffId: ctx.staff.id }), 201),
);
