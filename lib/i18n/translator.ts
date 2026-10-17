// Traducteur partagé par le serveur et le navigateur : il reçoit les messages déjà chargés
// (catalogue serveur, ou messages transmis au navigateur par le fournisseur I18nProvider).
import { createElement, Fragment, type ReactNode } from "react";
import type { Locale } from "./config";
import { isPluralMessage, renderMessage, splitRich, type MessageValue, type MessageVars } from "./format";
import type { Catalog, MessageKey, Namespace } from "./types";

export type RichTags = Record<string, (text: string) => ReactNode>;

export type Translator<NS extends Namespace> = {
  (key: MessageKey<NS>, vars?: MessageVars): string;
  // Message contenant des balises (<b>…</b>, <link>…</link>) rendues par les fonctions fournies.
  rich: (key: MessageKey<NS>, tags: RichTags, vars?: MessageVars) => ReactNode;
  // Clé connue seulement à l'exécution (code d'erreur, valeur d'une liste) : undefined si absente.
  dynamic: (key: string, vars?: MessageVars) => string | undefined;
  locale: Locale;
};

function lookup(messages: unknown, key: string): MessageValue | undefined {
  let node: unknown = messages;
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null || isPluralMessage(node)) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" || isPluralMessage(node) ? node : undefined;
}

// « fallback » : messages français, utilisés si une clé manque dans la langue demandée (le test
// tests/unit/i18n.test.ts garantit que cela n'arrive pas pour les fichiers livrés).
export function createTranslator<NS extends Namespace>(
  locale: Locale,
  namespace: NS,
  messages: Catalog[NS] | undefined,
  fallback?: Catalog[NS],
): Translator<NS> {
  const resolve = (key: string, vars?: MessageVars): string | undefined => {
    const value = lookup(messages, key) ?? lookup(fallback, key);
    return value === undefined ? undefined : renderMessage(locale, value, vars);
  };
  const t = ((key: string, vars?: MessageVars) => resolve(key, vars) ?? `${namespace}.${key}`) as Translator<NS>;
  t.dynamic = resolve;
  t.rich = (key, tags, vars) => {
    const text = resolve(key, vars) ?? `${namespace}.${key}`;
    return createElement(
      Fragment,
      null,
      ...splitRich(text).map((segment, index) => {
        const render = segment.tag ? tags[segment.tag] : undefined;
        return createElement(Fragment, { key: index }, render ? render(segment.text) : segment.text);
      }),
    );
  };
  t.locale = locale;
  return t;
}
