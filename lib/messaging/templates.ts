import { translator } from "@/lib/i18n/catalog";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import type { Catalog } from "@/lib/i18n/types";
import type { UnitLabel } from "@/lib/messaging/tokens";
import { PermanentOutboxError } from "@/lib/outbox/errors";

export type SmsTemplate = keyof Catalog["notifications"]["sms"];
export type WalletMessage = keyof Catalog["notifications"]["wallet"];

export function renderSms(template: string, vars: Record<string, string>, locale: Locale = DEFAULT_LOCALE): string {
  const text = translator(locale, "notifications").dynamic(`sms.${template}`, vars);
  if (text === undefined) throw new PermanentOutboxError(`gabarit SMS inconnu : ${template}`);
  return text;
}

export function renderMessage(key: WalletMessage, vars: Record<string, string>, locale: Locale = DEFAULT_LOCALE): string {
  return translator(locale, "notifications")(`wallet.${key}`, vars);
}

// « tampons » / « points » accordé au nombre, dans la langue voulue (règles, message de bienvenue).
export function unitLabel(type: "stamps" | "points", count: number, locale: Locale = DEFAULT_LOCALE): string {
  return translator(locale, "common")(type === "stamps" ? "card.units.stamps" : "card.units.points", { count });
}

// Unités d'une langue, pour remplir les messages du patron (lib/messaging/tokens.ts).
export function unitsIn(locale: Locale): UnitLabel {
  return (type, count) => unitLabel(type, count, locale);
}
