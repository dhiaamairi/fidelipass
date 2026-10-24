// Variables des messages écrits par le patron (automatisations, campagnes), remplacées carte par
// carte au moment de l'envoi. Fonctions pures, utilisées aussi par l'aperçu du tableau de bord.
// Chaque variable a un nom dans chaque langue ({prenom}, {firstname}, {vorname}…) : un message est
// compris quelle que soit la langue dans laquelle le patron l'a écrit. Les anciennes variables
// {balance} et {goal} (campagnes déjà écrites) restent comprises.
import { LOCALES, type Locale } from "@/lib/i18n/config";

export type MessageContext = {
  firstName: string;
  merchant: string;
  reward: string;
  type: "stamps" | "points";
  balance: number;
  goal: number;
};

export const MESSAGE_VARIABLES = ["firstName", "reward", "remaining", "progress", "target", "merchant"] as const;
export type MessageVariable = (typeof MESSAGE_VARIABLES)[number];

// Lettres sans accent : un nom de variable est fait de caractères \w.
// Les textes proposés (messages/*/automations.json) utilisent les noms anglais.
export const TOKEN_NAMES: Record<MessageVariable, Record<Locale, string>> = {
  firstName: { fr: "prenom", en: "firstname", it: "nome", de: "vorname", nl: "voornaam" },
  reward: { fr: "recompense", en: "reward", it: "premio", de: "belohnung", nl: "beloning" },
  remaining: { fr: "reste", en: "remaining", it: "mancanti", de: "rest", nl: "resterend" },
  progress: { fr: "solde", en: "progress", it: "saldo", de: "stand", nl: "saldo" },
  target: { fr: "objectif", en: "target", it: "obiettivo", de: "ziel", nl: "doel" },
  merchant: { fr: "commerce", en: "merchant", it: "negozio", de: "geschaeft", nl: "zaak" },
};

// Variables proposées au patron, dans sa langue (libellés : dashboard.json, messages.tokens).
export function messageTokens(locale: Locale): { variable: MessageVariable; token: string }[] {
  return MESSAGE_VARIABLES.map((variable) => ({ variable, token: `{${TOKEN_NAMES[variable][locale]}}` }));
}

// Texte proposé (variables en anglais) → variables dans la langue du patron.
export function localizeTokens(text: string, locale: Locale): string {
  return text.replace(/\{(\w+)\}/g, (match, name: string) => {
    const variable = MESSAGE_VARIABLES.find((v) => TOKEN_NAMES[v].en === name);
    return variable ? `{${TOKEN_NAMES[variable][locale]}}` : match;
  });
}

// « 3 tampons », « 1 point » : mot accordé au nombre, dans la langue du message.
export type UnitLabel = (type: "stamps" | "points", count: number) => string;

// Repli sans catalogue : en français, 0 et 1 sont au singulier.
export const frenchUnit: UnitLabel = (type, count) => {
  const unit = type === "stamps" ? "tampon" : "point";
  return Math.abs(count) >= 2 ? `${unit}s` : unit;
};

export function countLabel(count: number, type: "stamps" | "points", unit: UnitLabel = frenchUnit): string {
  return `${count} ${unit(type, count)}`;
}

// Seules les variables dont la valeur est connue sont remplacées : un message peut être rempli
// en deux temps (le commerce à la création de la campagne, le solde carte par carte).
export function fillMessage(text: string, ctx: Partial<MessageContext>, unit: UnitLabel = frenchUnit): string {
  const card = ctx.balance !== undefined && ctx.goal !== undefined ? { balance: ctx.balance, goal: ctx.goal } : null;
  const byVariable: Record<MessageVariable, string | undefined> = {
    firstName: ctx.firstName,
    merchant: ctx.merchant,
    reward: ctx.reward,
    progress: card ? `${card.balance} / ${card.goal}` : undefined,
    remaining: card && ctx.type ? countLabel(Math.max(0, card.goal - card.balance), ctx.type, unit) : undefined,
    target: card && ctx.type ? countLabel(card.goal, ctx.type, unit) : undefined,
  };
  const values = new Map<string, string | undefined>([
    ["balance", card ? String(card.balance) : undefined],
    ["goal", card ? String(card.goal) : undefined],
  ]);
  for (const variable of MESSAGE_VARIABLES) {
    for (const locale of LOCALES) values.set(TOKEN_NAMES[variable][locale], byVariable[variable]);
  }
  return text.replace(/\{(\w+)\}/g, (match, key: string) => values.get(key) ?? match);
}
