"use client";

// Traductions dans le navigateur. Les layouts serveur transmettent la langue et les messages utiles
// (pickMessages) à I18nProvider ; les composants clients les lisent avec useT / useLocale.
import { createContext, use, useLayoutEffect, useMemo, type ReactNode } from "react";
import frCommon from "@/messages/fr/common.json";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, splitLocalePrefix, type Locale } from "./config";
import { createTranslator, type Translator } from "./translator";
import type { Catalog, Messages, Namespace } from "./types";

type I18nValue = { locale: Locale; messages: Messages };
const I18nContext = createContext<I18nValue>({ locale: DEFAULT_LOCALE, messages: {} });

// Messages du navigateur pour le code hors React (lib/client/api.ts…), appelé seulement après
// un événement ou une requête : jamais pendant le rendu serveur.
const clientStore: I18nValue = { locale: DEFAULT_LOCALE, messages: {} };

export function I18nProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: ReactNode }) {
  const parent = use(I18nContext);
  const value = useMemo(() => ({ locale, messages: { ...parent.messages, ...messages } }), [locale, messages, parent.messages]);
  useLayoutEffect(() => {
    clientStore.locale = value.locale;
    Object.assign(clientStore.messages, value.messages);
  }, [value]);
  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useLocale(): Locale {
  return use(I18nContext).locale;
}

export function useT<NS extends Namespace>(namespace: NS): Translator<NS> {
  const { locale, messages } = use(I18nContext);
  return useMemo(() => createTranslator(locale, namespace, messages[namespace]), [locale, namespace, messages]);
}

// Repli des messages « common » hors composant (petit fichier, embarqué) : un message d'erreur
// reste lisible même avant le premier rendu d'un I18nProvider.
const FALLBACK: Messages = { common: frCommon };

// Hors composant React (gestionnaires d'erreurs, utilitaires du navigateur).
export function clientTranslator<NS extends Namespace>(namespace: NS): Translator<NS> {
  return createTranslator(clientStore.locale, namespace, clientStore.messages[namespace], FALLBACK[namespace] as Catalog[NS] | undefined);
}

export function clientLocale(): Locale {
  return clientStore.locale;
}

// Sélecteur de langue : préférence mémorisée un an, puis rechargement complet (toutes les pages
// et le cache du routeur repartent dans la nouvelle langue). Une adresse préfixée (/en/…) est
// réécrite sans préfixe pour que la nouvelle préférence s'applique.
export function switchLocale(locale: Locale): void {
  if (!isLocale(locale)) return;
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
  const prefixed = splitLocalePrefix(window.location.pathname);
  if (prefixed) window.location.assign(new URL(`${prefixed.rest}${window.location.search}${window.location.hash}`, window.location.origin).href);
  else window.location.reload();
}
