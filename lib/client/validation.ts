// Contrôles affichés pendant la saisie, pour corriger avant d'envoyer. Le serveur reste seul juge
// (schémas Zod) : ces règles reprennent les siennes sans les remplacer.
// `t` : messages « common » de la langue affichée (useT("common")).
import type { Translator } from "@/lib/i18n/translator";

type T = Translator<"common">;
const FIRST_NAME = /^[\p{L}\p{M}][\p{L}\p{M}' -]*$/u;

export function firstNameError(value: string, t: T): string | null {
  const name = value.trim();
  if (!name) return t("validation.firstNameRequired");
  if (name.length > 50) return t("validation.max50");
  if (!FIRST_NAME.test(name)) return t("validation.firstNameChars");
  return null;
}

// Numéro saisi librement (espaces, points, tirets, indicatif) : le serveur le normalise.
export function phoneError(value: string, t: T): string | null {
  const raw = value.trim();
  if (!raw) return t("validation.phoneRequired");
  if (!/^\+?[\d\s.()-]+$/.test(raw)) return t("validation.digitsOnly");
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 9) return t("validation.phoneIncomplete");
  if (digits.length > 15) return t("validation.phoneTooLong");
  return null;
}

export function emailError(value: string, t: T): string | null {
  const email = value.trim();
  if (!email) return t("validation.emailRequired");
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? null : t("validation.emailIncomplete");
}

export function pinError(value: string, t: T): string | null {
  return /^\d{4}$/.test(value) ? null : t("validation.pin");
}

export function rangeError(value: number, min: number, max: number, t: T): string | null {
  return Number.isInteger(value) && value >= min && value <= max ? null : t("validation.range", { min, max });
}
