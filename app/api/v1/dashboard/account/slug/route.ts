import { z } from "zod";
import { accountHandler } from "@/lib/api/handlers";
import { checkSlug } from "@/lib/dashboard/account";
import { assertRateLimit } from "@/lib/fraud/rateLimit";

// Formulaire de création du commerce : l'adresse de la page est-elle libre ? Réservé à un patron
// connecté (même sans commerce), avec une limite par compte : pas d'inventaire des adresses.
export const GET = accountHandler(z.object({ value: z.string().trim().min(1).max(80) }), async (user, input) => {
  await assertRateLimit({ key: `slug-check:owner:${user.id}`, limit: 120, windowSeconds: 600 });
  return checkSlug(input.value);
});
