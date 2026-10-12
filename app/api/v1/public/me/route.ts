import { after } from "next/server";
import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { clearCustomerCookieHeader } from "@/lib/auth/customer";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";
import { eraseCustomer } from "@/lib/privacy/erase";

// « Supprimer mes données » : anonymisation (SPEC §9), puis le cookie est effacé.
export const DELETE = publicHandler(
  z.object({}),
  async (ctx) => {
    const { customerId, merchantId } = ctx.customer;
    await eraseCustomer(merchantId, customerId, `customer:${customerId}`);
    after(dispatchOutboxSoon);
    return Response.json(
      { ok: true },
      { headers: { "Set-Cookie": clearCustomerCookieHeader(), "Cache-Control": "no-store" } },
    );
  },
  { requireCustomer: true },
);
