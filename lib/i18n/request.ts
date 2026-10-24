// Langue d'une requête d'API : cookie de préférence (sélecteur), puis langue du navigateur.
// Sans dépendance à Next : utilisable dans les routes, les enveloppes et les tests.
import { LOCALE_COOKIE, resolveLocale, type Locale } from "./config";

function readCookie(header: string | null, name: string): string | null {
  for (const part of header?.split(";") ?? []) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

export function requestLocale(request: Request): Locale {
  return resolveLocale(readCookie(request.headers.get("cookie"), LOCALE_COOKIE), request.headers.get("accept-language"));
}
