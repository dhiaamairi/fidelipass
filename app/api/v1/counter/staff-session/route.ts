import { z } from "zod";
import { counterHandler, json } from "@/lib/api/handlers";
import { closeStaffSession, openStaffSession } from "@/lib/auth/staff";
import { validationKey } from "@/lib/api/errors";

const loginSchema = z.object({ pin: z.string().regex(/^\d{4}$/, validationKey("pinFormat")) });

export const POST = counterHandler(
  loginSchema,
  async (ctx, input) => json(await openStaffSession(ctx.device, input.pin), 201),
  { requireStaff: false, idempotency: "none" },
);

export const DELETE = counterHandler(
  z.object({}),
  async (ctx) => {
    await closeStaffSession(ctx.merchantId, ctx.staff.sessionId);
    return { ok: true };
  },
  { idempotency: "none" },
);
