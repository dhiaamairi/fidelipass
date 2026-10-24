// Langue des pages et composants serveur : segment racine app/[lang], posé par proxy.ts.
// Les routes d'API utilisent requestLocale (lib/i18n/request.ts).
import { lang } from "next/root-params";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";
import { translator } from "./catalog";
import type { Namespace } from "./types";

export async function getLocale(): Promise<Locale> {
  const value = await lang();
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export async function getT<NS extends Namespace>(namespace: NS) {
  return translator(await getLocale(), namespace);
}
