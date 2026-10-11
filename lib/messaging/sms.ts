// Envoi des SMS (appelé uniquement par l'outbox, jamais dans le chemin d'une requête).
// Brevo : POST /v3/transactionalSMS/send (l'ancien /v3/transactionalSMS/sms est déprécié).
import { PermanentOutboxError } from "@/lib/outbox/errors";
import { logInfo } from "@/lib/log";

const BREVO_URL = "https://api.brevo.com/v3/transactionalSMS/send";
// Caractères sûrs pour un SMS en alphabet GSM (160 caractères) ; sinon envoi en Unicode (70).
const GSM_SAFE = /^[A-Za-z0-9 \n.,:;!?'"()+\-/@%&*#=_éèàùÉìòÇØøÅåÄÖÑÜöñüà€£$]*$/;

export async function sendSms(phoneE164: string, text: string, tag: string): Promise<void> {
  const provider = process.env.SMS_PROVIDER ?? "brevo";
  const apiKey = process.env.SMS_PROVIDER_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV === "production") throw new Error("SMS_PROVIDER_API_KEY manquant");
    // Développement local : le SMS est affiché dans le terminal, numéro masqué.
    logInfo("sms_dev", { to: `${phoneE164.slice(0, 4)}••••${phoneE164.slice(-2)}`, text });
    return;
  }
  if (provider !== "brevo") throw new PermanentOutboxError(`fournisseur SMS non pris en charge : ${provider}`);

  const response = await fetch(BREVO_URL, {
    method: "POST",
    headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: process.env.SMS_SENDER || "FideliPass",
      recipient: phoneE164,
      content: text,
      type: "transactional",
      tag,
      unicodeEnabled: !GSM_SAFE.test(text),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (response.ok) return;
  // 400 : numéro ou contenu refusé, inutile de réessayer. Le reste (401, 429, 5xx) sera réessayé.
  if (response.status === 400) throw new PermanentOutboxError(`Brevo SMS refusé (${response.status})`);
  throw new Error(`Brevo SMS en échec (${response.status})`);
}
