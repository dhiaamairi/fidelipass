import { z } from "zod";
import { publicHandler } from "@/lib/api/handlers";
import { customerGoogleSaveUrl } from "@/lib/wallet/google-updates";

// Lien d'ajout à Google Wallet (cookie obligatoire) → redirection vers pay.google.com.
export const GET = publicHandler(
  z.object({ id: z.uuid() }),
  async (ctx, input) => Response.redirect(await customerGoogleSaveUrl(ctx.customer, input.id), 302),
  { requireCustomer: true },
);
