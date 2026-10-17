import { after } from "next/server";
import { z } from "zod";
import { json, publicHandler } from "@/lib/api/handlers";
import { enrollmentSchema, slugSchema } from "@/lib/api/schemas";
import { withCustomerCookie } from "@/lib/auth/customer";
import { publicEnroll } from "@/lib/loyalty/enroll";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

const schema = enrollmentSchema.extend({ slug: slugSchema, turnstileToken: z.string().max(4096).optional() });

// SPEC §5.5. Numéro déjà inscrit : « otp_required », sans rien révéler du client.
export const POST = publicHandler(
  schema,
  async (ctx, input) => {
    const result = await publicEnroll({ ...input, locale: ctx.locale }, ctx.ip);
    after(dispatchOutboxSoon);
    if (result.status === "otp_required") return json({ status: "otp_required" });
    return withCustomerCookie(result.session, { cardId: result.cardId, status: "created" }, 201);
  },
  { rateLimit: { scope: "enroll", limit: 10, windowSeconds: 3600 } },
);
