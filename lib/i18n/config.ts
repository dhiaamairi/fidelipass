// Langues de la plateforme. Module pur (aucune dépendance) : utilisable dans proxy.ts, le serveur
// et le navigateur.

export const LOCALES = ["fr", "en", "it", "de", "nl"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";

// Préférence de langue (cookie fonctionnel, exempté de consentement) : posé par le sélecteur.
export const LOCALE_COOKIE = "fp_locale";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// Nom de chaque langue dans sa propre langue (sélecteur).
export const LOCALE_NAMES: Record<Locale, string> = {
  fr: "Français",
  en: "English",
  it: "Italiano",
  de: "Deutsch",
  nl: "Nederlands",
};

// Formats des nombres et des dates (Intl) : conventions européennes pour chaque langue.
export const INTL_LOCALES: Record<Locale, string> = {
  fr: "fr-FR",
  en: "en-GB",
  it: "it-IT",
  de: "de-DE",
  nl: "nl-NL",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

// En-tête Accept-Language (« nl-BE,nl;q=0.9,en;q=0.8 ») → première langue prise en charge, par
// ordre de préférence. Seule la langue compte (fr-BE, fr-CH → fr).
export function matchAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const ranked = header
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.map((p) => /^\s*q=([0-9.]+)\s*$/.exec(p)?.[1]).find(Boolean);
      return { language: tag.trim().toLowerCase().split("-")[0] ?? "", q: q === undefined ? 1 : Number(q), index };
    })
    .filter((entry) => entry.language && Number.isFinite(entry.q) && entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  return ranked.map((entry) => entry.language).find(isLocale) ?? null;
}

// Cookie de préférence d'abord, puis langue du téléphone, puis français.
export function resolveLocale(cookieValue: string | null | undefined, acceptLanguage: string | null | undefined): Locale {
  if (isLocale(cookieValue)) return cookieValue;
  return matchAcceptLanguage(acceptLanguage) ?? DEFAULT_LOCALE;
}

// « /en/dashboard » → { locale: "en", rest: "/dashboard" } ; sans préfixe de langue → null.
export function splitLocalePrefix(pathname: string): { locale: Locale; rest: string } | null {
  const match = /^\/([a-z]{2})(\/.*)?$/.exec(pathname);
  if (!match || !isLocale(match[1])) return null;
  return { locale: match[1], rest: match[2] ?? "/" };
}
