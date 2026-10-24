import { after } from "next/server";
import { z } from "zod";
import { validationKey } from "@/lib/api/errors";
import { accountHandler, dashboardHandler, json } from "@/lib/api/handlers";
import { createMerchantAccount, getAccount, updateMerchant } from "@/lib/dashboard/account";
import { BUSINESS_KIND_IDS } from "@/lib/dashboard/business-kinds";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

const createSchema = z.object({
  merchantName: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(48).optional(),
  storeName: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().max(200).optional(),
  rewardLabel: z.string().trim().min(2).max(60).optional(),
  goal: z.number().int().min(2).max(50).default(10),
  kind: z.enum(BUSINESS_KIND_IDS).optional(),
  acceptTerms: z.literal(true, { message: validationKey("acceptTerms") }),
});

// Après le premier lien magique : crée le commerce, sa boutique et son programme (idempotent).
export const POST = accountHandler(createSchema, async (user, input, locale) => {
  const result = await createMerchantAccount(user, input, locale);
  if (result.status === "created") after(dispatchOutboxSoon); // classe Google Wallet
  return json(result, result.status === "created" ? 201 : 200);
});

// Commerce et abonnement du patron connecté.
export const GET = dashboardHandler(z.object({}), async (ctx) => getAccount(ctx.merchantId), { permission: "stats:read" });

// Infos du commerce : nom (redessine les cartes installées) et email du rapport du lundi.
const updateSchema = z
  .object({ name: z.string().trim().min(2).max(80).optional(), ownerEmail: z.string().trim().toLowerCase().email().max(254).optional() })
  .refine((v) => v.name !== undefined || v.ownerEmail !== undefined, { message: validationKey("noChanges") });

export const PATCH = dashboardHandler(
  updateSchema,
  async (ctx, input) => {
    const result = await updateMerchant(ctx.merchantId, ctx.userId, input);
    after(dispatchOutboxSoon);
    return result;
  },
  // Même suspendu : l'e-mail du patron reçoit les relances de paiement, il doit rester modifiable.
  { permission: "merchant:update", allowWhenInactive: true },
);
