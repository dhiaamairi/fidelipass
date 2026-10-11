import messages from "@/messages/fr.json";
import { PermanentOutboxError } from "@/lib/outbox/errors";

export type SmsTemplate = keyof typeof messages.sms;

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match);
}

export function renderSms(template: string, vars: Record<string, string>): string {
  if (!Object.hasOwn(messages.sms, template)) throw new PermanentOutboxError(`gabarit SMS inconnu : ${template}`);
  return fill(messages.sms[template as SmsTemplate], vars);
}

export function renderMessage(key: keyof typeof messages.wallet, vars: Record<string, string>): string {
  return fill(messages.wallet[key], vars);
}
