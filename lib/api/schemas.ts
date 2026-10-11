import { z } from "zod";

// Contenu du QR de la carte : « fp:<qr_token> ». Le préfixe est accepté (douchette USB).
export const cardTokenSchema = z
  .string()
  .trim()
  .transform((value) => (value.startsWith("fp:") ? value.slice(3) : value))
  .pipe(z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, "Jeton de carte invalide"));

// Méthodes disponibles au comptoir dans le MVP (counter_qr et nfc : V2/V3).
export const counterMethodSchema = z.enum(["scan", "phone", "scanner_usb"]).default("scan");

export const amountSchema = z
  .number()
  .positive()
  .max(100_000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, "Deux décimales maximum");
