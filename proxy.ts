// Langue des pages : chaque adresse est servie, sans changer l'URL visible, par sa version
// app/[lang]/… dans la langue choisie (cookie fp_locale, posé par le sélecteur), sinon dans celle
// du téléphone (Accept-Language), sinon en français. Les QR codes et les liens imprimés
// (/{slug}, /c/…, /counter, /dashboard) restent donc identiques dans toutes les langues.
// Une adresse préfixée (/en, /it/confidentialite) est servie telle quelle et devient la préférence.
import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, resolveLocale, splitLocalePrefix } from "@/lib/i18n/config";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const prefixed = splitLocalePrefix(pathname);
  if (prefixed) {
    const response = NextResponse.next();
    if (request.cookies.get(LOCALE_COOKIE)?.value !== prefixed.locale) {
      response.cookies.set(LOCALE_COOKIE, prefixed.locale, { path: "/", maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: "lax" });
    }
    return response;
  }
  const locale = resolveLocale(request.cookies.get(LOCALE_COOKIE)?.value, request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Pages uniquement : ni API (la langue y est lue par requestLocale), ni retour d'authentification,
  // ni fichiers internes de Next, ni fichiers statiques (tout chemin contenant un point).
  matcher: ["/((?!api/|auth/|_next/|.*\\.).*)"],
};
