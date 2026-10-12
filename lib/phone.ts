import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

// Numéro saisi (« 06 12 34 56 78 », « +32 470… ») → E.164, avec le pays du commerce par défaut.
export function normalizePhone(raw: string, defaultCountry: string): string | null {
  const parsed = parsePhoneNumberFromString(raw, defaultCountry.toUpperCase() as CountryCode);
  return parsed?.isValid() ? parsed.number : null;
}
