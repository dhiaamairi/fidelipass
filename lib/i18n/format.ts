// Mise en forme des messages traduits. Module pur, partagé par le serveur et le navigateur.
import { INTL_LOCALES, type Locale } from "./config";

// Un message est un texte, ou un jeu de formes plurielles choisi par la variable « count ».
export type PluralMessage = { other: string; zero?: string; one?: string; two?: string; few?: string; many?: string };
export type MessageValue = string | PluralMessage;
export type MessageVars = Record<string, string | number>;

export function isPluralMessage(value: unknown): value is PluralMessage {
  return typeof value === "object" && value !== null && typeof (value as { other?: unknown }).other === "string";
}

// « {merchant} : votre code est {code} » → variables remplacées (une variable absente reste visible).
export function fill(template: string, vars: MessageVars = {}, locale?: Locale): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = vars[key];
    if (value === undefined) return match;
    return typeof value === "number" && locale ? formatNumber(locale, value) : String(value);
  });
}

// Forme plurielle selon les règles de la langue (Intl.PluralRules), « zero » si prévu pour 0.
export function pickPlural(locale: Locale, message: PluralMessage, count: number): string {
  if (count === 0 && message.zero !== undefined) return message.zero;
  const category = new Intl.PluralRules(INTL_LOCALES[locale]).select(count) as keyof PluralMessage;
  return message[category] ?? message.other;
}

export function renderMessage(locale: Locale, value: MessageValue, vars?: MessageVars): string {
  const template = isPluralMessage(value) ? pickPlural(locale, value, Number(vars?.count ?? 0)) : value;
  return fill(template, vars, locale);
}

// Balises simples dans un message (« Votre carte <b>vous attend</b> ») : découpage en segments,
// rendus en éléments React par t.rich. Pas d'imbrication, pas d'attributs.
export type RichSegment = { tag: null; text: string } | { tag: string; text: string };
export function splitRich(message: string): RichSegment[] {
  const segments: RichSegment[] = [];
  const pattern = /<(\w+)>([\s\S]*?)<\/\1>/g;
  let last = 0;
  for (const match of message.matchAll(pattern)) {
    if (match.index > last) segments.push({ tag: null, text: message.slice(last, match.index) });
    segments.push({ tag: match[1] ?? "", text: match[2] ?? "" });
    last = match.index + match[0].length;
  }
  if (last < message.length) segments.push({ tag: null, text: message.slice(last) });
  return segments;
}

// Nombres et dates au format de la langue (fuseau Europe/Paris par défaut pour l'affichage).
export function formatNumber(locale: Locale, value: number, options?: Intl.NumberFormatOptions): string {
  return value.toLocaleString(INTL_LOCALES[locale], options);
}

export function formatDate(locale: Locale, date: Date | string | number, options?: Intl.DateTimeFormatOptions): string {
  return new Date(date).toLocaleDateString(INTL_LOCALES[locale], { timeZone: "Europe/Paris", ...options });
}

export function formatDateTime(locale: Locale, date: Date | string | number, options?: Intl.DateTimeFormatOptions): string {
  return new Date(date).toLocaleString(INTL_LOCALES[locale], { timeZone: "Europe/Paris", ...options });
}

export function formatTime(locale: Locale, date: Date | string | number, options?: Intl.DateTimeFormatOptions): string {
  return new Date(date).toLocaleTimeString(INTL_LOCALES[locale], { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", ...options });
}
