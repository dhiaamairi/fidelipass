import { z } from "zod";
import { json, publicHandler } from "@/lib/api/handlers";
import { createCheckin } from "@/lib/counter/checkin";

const tokenSchema = z.string().trim().min(10).max(120);

// Le client a scanné le QR du comptoir (`token`) ou touché le présentoir NFC (`nfc`) : sa demande
// de tampon part vers la tablette. Sans carte (pas de cookie) : 401, la page propose l'inscription.
export const POST = publicHandler(
  z.union([z.object({ token: tokenSchema }).strict(), z.object({ nfc: tokenSchema }).strict()]),
  async (ctx, input) =>
    json(await createCheckin(ctx.customer, "nfc" in input ? { method: "nfc", token: input.nfc } : { method: "counter_qr", token: input.token }), 201),
  { requireCustomer: true, rateLimit: { scope: "checkin", limit: 20, windowSeconds: 60 } },
);
