import { after } from "next/server";
import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { phoneInputSchema, slugSchema } from "@/lib/api/schemas";
import { sendRecoveryCode } from "@/lib/auth/otp";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

const schema = z.object({ slug: slugSchema, phone: phoneInputSchema });

// Même réponse que le numéro soit client ou non (seuls les clients reçoivent un SMS).
export const POST = publicHandler(
  schema,
  async (ctx, input) => {
    await sendRecoveryCode(input.slug, input.phone, ctx.locale);
    after(dispatchOutboxSoon);
    return { status: "sent" };
  },
  { rateLimit: { scope: "otp", limit: 20, windowSeconds: 3600 } },
);
