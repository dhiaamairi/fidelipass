import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { phoneInputSchema, slugSchema } from "@/lib/api/schemas";
import { withCustomerCookie } from "@/lib/auth/customer";
import { verifyRecoveryCode } from "@/lib/auth/otp";
import { validationKey } from "@/lib/api/errors";

const schema = z.object({ slug: slugSchema, phone: phoneInputSchema, code: z.string().regex(/^\d{6}$/, validationKey("otpFormat")) });

// 5 essais par code ; code juste → cookie fp_customer posé.
export const POST = publicHandler(schema, async (_ctx, input) => {
  const { merchantId, customerId, cardId } = await verifyRecoveryCode(input.slug, input.phone, input.code);
  return withCustomerCookie({ merchantId, customerId }, { cardId, status: "verified" });
});
