import { after } from "next/server";
import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { phoneInputSchema, slugSchema } from "@/lib/api/schemas";
import { sendRecoveryCode } from "@/lib/auth/otp";
import { assertHuman } from "@/lib/auth/turnstile";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

// channel « sms » : le client préfère le SMS (pas accès à sa boîte mail) ; sinon e-mail s'il en a un.
const schema = z.object({
  slug: slugSchema,
  phone: phoneInputSchema,
  channel: z.enum(["auto", "sms"]).default("auto"),
  turnstileToken: z.string().max(4096).optional(),
});

// Anti-robot obligatoire : un code peut partir par SMS, payé par le commerce. Même réponse que le
// numéro soit client ou non (seuls les clients reçoivent un code), et quel que soit le moyen d'envoi.
export const POST = publicHandler(
  schema,
  async (ctx, input) => {
    await assertHuman(input.turnstileToken, ctx.ip);
    await sendRecoveryCode(input.slug, input.phone, ctx.locale, input.channel);
    after(dispatchOutboxSoon);
    return { status: "sent" };
  },
  { rateLimit: { scope: "otp", limit: 20, windowSeconds: 3600 } },
);
