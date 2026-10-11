import { after } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { toErrorResponse } from "@/lib/api/errors";
import { handleStripeWebhook } from "@/lib/billing/stripe";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

// Webhooks Stripe (SPEC §10) : corps BRUT pour vérifier la signature, chaque événement traité une fois.
export async function POST(request: Request): Promise<Response> {
  try {
    const outcome = await handleStripeWebhook(await request.text(), request.headers.get("stripe-signature"));
    if (outcome === "processed") after(dispatchOutboxSoon); // emails au patron
    return Response.json({ received: true, outcome });
  } catch (error) {
    unstable_rethrow(error);
    return toErrorResponse(error);
  }
}
