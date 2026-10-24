import { z } from "zod";
import { dashboardHandler } from "@/lib/api/handlers";
import { updateMerchantLocale } from "@/lib/dashboard/account";
import { LOCALES } from "@/lib/i18n/config";

// Langue du commerce (sélecteur de langue du tableau de bord) : un simple choix d'affichage,
// permis même quand l'abonnement est suspendu.
export const PUT = dashboardHandler(z.object({ locale: z.enum(LOCALES) }), async (ctx, input) => updateMerchantLocale(ctx.merchantId, input.locale), {
  permission: "merchant:update",
  allowWhenInactive: true,
});
