import { after } from "next/server";
import { counterHandler, json } from "@/lib/api/handlers";
import { enrollmentSchema } from "@/lib/api/schemas";
import { enrollAtCounter } from "@/lib/loyalty/enroll";
import { dispatchOutboxSoon } from "@/lib/outbox/dispatch";

// Inscription par l'employé (client présent, consentement demandé oralement → faux par défaut).
// Client déjà inscrit : sa carte est renvoyée (l'employé peut déjà le retrouver par son numéro).
// Langue du client : celle du comptoir (l'employé sert sa clientèle dans cette langue).
export const POST = counterHandler(enrollmentSchema, async (ctx, input) => {
  const result = await enrollAtCounter(
    {
      merchantId: ctx.merchantId,
      storeId: ctx.storeId,
      deviceId: ctx.device.id,
      staff: { id: ctx.staff.id, role: ctx.staff.role },
    },
    { ...input, locale: ctx.locale },
  );
  if (result.status === "created") after(dispatchOutboxSoon);
  return json(result, result.status === "created" ? 201 : 200);
});
