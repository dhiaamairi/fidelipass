// Envoi des emails au patron (appelé uniquement par l'outbox). Fournisseur : Brevo, comme les SMS
// (POST /v3/smtp/email). Sans clé en développement : l'email est affiché dans le terminal.
import { translator } from "@/lib/i18n/catalog";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import type { Catalog } from "@/lib/i18n/types";
import { logInfo } from "@/lib/log";
import { PermanentOutboxError } from "@/lib/outbox/errors";

const BREVO_EMAIL_URL = "https://api.brevo.com/v3/smtp/email";
export type EmailTemplate = keyof Catalog["notifications"]["email"];

// Langue du commerce (merchants.locale), fixée au moment de la mise en file.
export function renderEmail(template: string, vars: Record<string, string>, locale: Locale = DEFAULT_LOCALE): { subject: string; text: string } {
  const t = translator(locale, "notifications");
  const subject = t.dynamic(`email.${template}.subject`, vars);
  const text = t.dynamic(`email.${template}.text`, vars);
  if (subject === undefined || text === undefined) throw new PermanentOutboxError(`gabarit email inconnu : ${template}`);
  return { subject, text };
}

// « FidéliPass <bonjour@exemple.fr> » → { name, email }
function sender(): { name: string; email: string } {
  const from = process.env.EMAIL_FROM ?? "FidéliPass <bonjour@fidelipass.test>";
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return match ? { name: match[1] || "FidéliPass", email: match[2] ?? from } : { name: "FidéliPass", email: from.trim() };
}

export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const apiKey = process.env.EMAIL_PROVIDER_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV === "production") throw new Error("EMAIL_PROVIDER_API_KEY manquant");
    logInfo("email_dev", { to: to.replace(/^(.).*(@.*)$/, "$1•••$2"), subject });
    return;
  }
  const response = await fetch(BREVO_EMAIL_URL, {
    method: "POST",
    headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: sender(), to: [{ email: to }], subject, textContent: text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.ok) return;
  if (response.status === 400) throw new PermanentOutboxError(`Brevo email refusé (${response.status})`);
  throw new Error(`Brevo email en échec (${response.status})`);
}
