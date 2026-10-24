import { z } from "zod";
import { dashboardHandler, json } from "@/lib/api/handlers";
import { createStaff, listStaff, updateStaff } from "@/lib/dashboard/team";
import { validationKey } from "@/lib/api/errors";

const pin = z.string().regex(/^\d{4}$/, validationKey("pinFormat"));
const role = z.enum(["owner", "manager", "staff"]);

export const GET = dashboardHandler(z.object({}), async (ctx) => listStaff(ctx.merchantId), { permission: "staff:manage" });

// PIN haché (argon2id) et unique parmi les employés actifs → sinon 409 PIN_ALREADY_USED.
export const POST = dashboardHandler(
  z.object({ name: z.string().trim().min(1).max(60), role: role.default("staff"), storeId: z.uuid().nullable().optional(), pin }),
  async (ctx, input) => json(await createStaff(ctx.merchantId, input, ctx.userId), 201),
  { permission: "staff:manage" },
);

// Permis même abonnement suspendu ou essai terminé : désactiver un employé parti ou changer un PIN
// connu de trop de monde ne doit jamais être bloqué par un impayé.
export const PATCH = dashboardHandler(
  z
    .object({
      id: z.uuid(),
      name: z.string().trim().min(1).max(60).optional(),
      role: role.optional(),
      storeId: z.uuid().nullable().optional(),
      active: z.boolean().optional(),
      pin: pin.optional(),
    })
    .refine((v) => Object.keys(v).some((key) => key !== "id"), validationKey("noChanges")),
  async (ctx, input) => updateStaff(ctx.merchantId, input, ctx.userId),
  { permission: "staff:manage", allowWhenInactive: true },
);
