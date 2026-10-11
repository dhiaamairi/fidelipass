import { after } from "next/server";
import { z } from "zod";
import { accountHandler, dashboardHandler, json } from "@/lib/api/handlers";
import { createMerchantAccount, getAccount } from "@/lib/dashboard/account";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

const createSchema = z.object({
  merchantName: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(48).optional(),
  storeName: z.string().trim().min(2).max(80).optional(),
  address: z.string().trim().max(200).optional(),
  rewardLabel: z.string().trim().min(2).max(60).default("Récompense offerte"),
  goal: z.number().int().min(2).max(50).default(10),
});

// Après le premier lien magique : crée le commerce, sa boutique et son programme (idempotent).
export const POST = accountHandler(createSchema, async (user, input) => {
  const result = await createMerchantAccount(user, input);
  if (result.status === "created") after(dispatchOutboxSoon); // classe Google Wallet
  return json(result, result.status === "created" ? 201 : 200);
});

// Commerce et abonnement du patron connecté.
export const GET = dashboardHandler(z.object({}), async (ctx) => getAccount(ctx.merchantId), { permission: "stats:read" });
