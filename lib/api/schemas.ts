import { z } from "zod";
import { validationKey } from "@/lib/i18n/keys";

// Contenu du QR de la carte : « fp:<qr_token> ». Le préfixe est accepté (douchette USB).
export const cardTokenSchema = z
  .string()
  .trim()
  .transform((value) => (value.startsWith("fp:") ? value.slice(3) : value))
  .pipe(z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, validationKey("cardToken")));

// Méthodes disponibles au comptoir dans le MVP (counter_qr et nfc : V2/V3).
export const counterMethodSchema = z.enum(["scan", "phone", "scanner_usb"]).default("scan");

export const amountSchema = z
  .number()
  .positive()
  .max(100_000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, validationKey("twoDecimals"));

export const slugSchema = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/, validationKey("slug"));

export const phoneInputSchema = z.string().trim().min(6).max(32);

export const firstNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .regex(/^[\p{L}\p{M}][\p{L}\p{M}' -]*$/u, validationKey("firstName"));

// Ce que le client saisit pour s'inscrire (prénom + téléphone, consentement jamais coché par défaut).
export const enrollmentSchema = z.object({
  firstName: firstNameSchema,
  phone: phoneInputSchema,
  consentMarketing: z.boolean().default(false),
});
