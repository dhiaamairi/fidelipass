import { after } from "next/server";
import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { getCustomerDetail } from "@/lib/dashboard/customers";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";
import { eraseCustomer } from "@/lib/privacy/erase";

const schema = z.object({ id: z.uuid() });

export const GET = dashboardHandler(schema, async (ctx, input) => getCustomerDetail(ctx.merchantId, input.id), {
  permission: "customers:read",
});

// Suppression à la demande du client = anonymisation (SPEC §9). Obligation RGPD : jamais bloquée
// par un abonnement inactif.
export const DELETE = dashboardHandler(
  schema,
  async (ctx, input) => {
    const result = await eraseCustomer(ctx.merchantId, input.id, `owner:${ctx.userId}`);
    after(dispatchOutboxSoon);
    return result;
  },
  { permission: "customers:delete", allowWhenInactive: true },
);
