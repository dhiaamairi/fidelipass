// Types des messages, déduits des fichiers français (messages/fr/*.json, la référence).
// Imports de type uniquement : aucun fichier JSON n'entre dans le code envoyé au navigateur.
import type admin from "@/messages/fr/admin.json";
import type automations from "@/messages/fr/automations.json";
import type common from "@/messages/fr/common.json";
import type counter from "@/messages/fr/counter.json";
import type dashboard from "@/messages/fr/dashboard.json";
import type editor from "@/messages/fr/editor.json";
import type errors from "@/messages/fr/errors.json";
import type fallback from "@/messages/fr/fallback.json";
import type help from "@/messages/fr/help.json";
import type home from "@/messages/fr/home.json";
import type legal from "@/messages/fr/legal.json";
import type notifications from "@/messages/fr/notifications.json";
import type publicMessages from "@/messages/fr/public.json";
import type validation from "@/messages/fr/validation.json";

export type Catalog = {
  admin: typeof admin;
  automations: typeof automations;
  common: typeof common;
  counter: typeof counter;
  dashboard: typeof dashboard;
  editor: typeof editor;
  errors: typeof errors;
  fallback: typeof fallback;
  help: typeof help;
  home: typeof home;
  legal: typeof legal;
  notifications: typeof notifications;
  public: typeof publicMessages;
  validation: typeof validation;
};

export type Namespace = keyof Catalog;
export const NAMESPACES = [
  "admin",
  "automations",
  "common",
  "counter",
  "dashboard",
  "editor",
  "errors",
  "fallback",
  "help",
  "home",
  "legal",
  "notifications",
  "public",
  "validation",
] as const satisfies readonly Namespace[];

// Chemins « a.b.c » vers chaque message (texte, ou objet de formes plurielles avec « other »).
type Leaves<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : T[K] extends { other: string }
      ? `${Prefix}${K}`
      : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey<NS extends Namespace> = Leaves<Catalog[NS]>;
export type Messages = { [NS in Namespace]?: Catalog[NS] };
