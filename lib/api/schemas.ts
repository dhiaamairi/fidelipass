import { z } from "zod";
import { validationKey } from "@/lib/i18n/keys";
import { GIFT_MAX_CENTS, GIFT_MIN_CENTS, isGiftCode, normalizeGiftCode } from "@/lib/loyalty/gift-code";

// Contenu du QR de la carte : « fp:<qr_token> ». Le préfixe est accepté (douchette USB).
export const cardTokenSchema = z
  .string()
  .trim()
  .transform((value) => (value.startsWith("fp:") ? value.slice(3) : value))
  .pipe(z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, validationKey("cardToken")));

// Méthodes du comptoir : appareil photo, téléphone, douchette, carte ou porte-clés NFC lu par la
// tablette (Web NFC). counter_qr n'arrive que par la validation d'une demande de tampon.
export const counterMethodSchema = z.enum(["scan", "phone", "scanner_usb", "nfc"]).default("scan");

export const amountSchema = z
  .number()
  .positive()
  .max(100_000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, validationKey("twoDecimals"));

// Code d'une carte cadeau, saisi ou lu dans le QR (« fg:<code> ») ; tirets, espaces et minuscules tolérés.
export const giftCodeSchema = z
  .string()
  .trim()
  .transform((value) => normalizeGiftCode(value.startsWith("fg:") ? value.slice(3) : value))
  .refine(isGiftCode, validationKey("giftCode"));

// Montant d'une carte cadeau, en centimes entiers (1 € à 1 000 €).
export const giftAmountSchema = z.int(validationKey("giftAmount")).min(GIFT_MIN_CENTS, validationKey("giftAmount")).max(GIFT_MAX_CENTS, validationKey("giftAmount"));

export const slugSchema = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/, validationKey("slug"));

export const phoneInputSchema = z.string().trim().min(6).max(32);

export const firstNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .regex(/^[\p{L}\p{M}][\p{L}\p{M}' -]*$/u, validationKey("firstName"));

// Anniversaire facultatif : jour et mois seulement (minimisation, CLAUDE.md règle 9) ; le 29 février
// est accepté (fêté le 28 les années non bissextiles).
export const birthdaySchema = z
  .object({ month: z.number().int().min(1).max(12), day: z.number().int().min(1).max(31) })
  .refine(({ month, day }) => day <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]!, { message: validationKey("birthday"), path: ["day"] });

// E-mail facultatif du client (messages de la carte, code de récupération), rangé en minuscules.
export const customerEmailSchema = z.string().trim().toLowerCase().max(254).email(validationKey("email"));

// Ce que le client saisit pour s'inscrire (prénom + téléphone, consentement jamais coché par défaut).
export const enrollmentSchema = z.object({
  firstName: firstNameSchema,
  phone: phoneInputSchema,
  consentMarketing: z.boolean().default(false),
  birthday: birthdaySchema.optional(),
  email: customerEmailSchema.optional(),
  // Code du lien de parrainage (/{slug}?ref=…) ; inconnu : ignoré, l'inscription se fait quand même.
  referralCode: z.string().regex(/^[A-Za-z0-9_-]{6,16}$/).optional().catch(undefined),
});
