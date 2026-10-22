// E-mails de la carte aux clients qui ont donné leur adresse (Brevo, gratuit dans la limite de
// l'offre) : bienvenue avec le lien de la carte, récompense, « presque là », campagnes. Comme les
// notifications web : appelé à la FIN des handlers outbox et ne lève jamais d'exception (un nouvel
// essai après un échec Apple ou Google ne renvoie pas l'e-mail). Jamais à un client désinscrit.
// Chaque e-mail porte le lien de la carte (jeton de reprise après le « # » : il l'ouvre sur
// n'importe quel téléphone) et le lien de désinscription.
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { signCardResumeToken } from "@/lib/auth/card-link";
import { signUnsubscribeToken } from "@/lib/auth/email-link";
import { cards, customers, merchants } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { logError } from "@/lib/log";
import { renderEmail, sendEmail } from "@/lib/messaging/email";
import type { CardNotification } from "./web-push";

export type EmailSend = (to: string, subject: string, text: string) => Promise<void>;
export type CardEmailReport = { sent: number; failed: number };

const CONCURRENCY = 5;

// En production, sans clé Brevo, rien ne part ; en développement, l'e-mail s'affiche dans le terminal.
export function customerEmailConfigured(): boolean {
  return Boolean(process.env.EMAIL_PROVIDER_API_KEY) || process.env.NODE_ENV !== "production";
}

export function cardLink(appUrl: string, cardId: string, resumeToken: string): string {
  return `${appUrl}/c/${cardId}#k=${encodeURIComponent(resumeToken)}`;
}

export function unsubscribeLink(appUrl: string, token: string): string {
  return `${appUrl}/desinscription#t=${encodeURIComponent(token)}`;
}

// `welcome` : e-mail d'inscription (message de bienvenue du patron s'il est actif, sinon texte seul).
export async function sendCardEmails(
  merchantId: string,
  items: { cardId: string; notification: CardNotification | null }[],
  options: { kind?: "welcome" | "message"; send?: EmailSend } = {},
): Promise<CardEmailReport> {
  const report: CardEmailReport = { sent: 0, failed: 0 };
  const appUrl = process.env.APP_URL;
  if (!customerEmailConfigured() || items.length === 0 || !appUrl) return report;
  const send = options.send ?? sendEmail;
  const template = options.kind === "welcome" ? "card_welcome" : "card_message";
  try {
    const byCard = new Map(items.map((item) => [item.cardId, item.notification]));
    const rows = await withMerchant(merchantId, (tx) =>
      tx
        .select({
          cardId: cards.id,
          customerId: customers.id,
          email: customers.email,
          firstName: customers.firstName,
          locale: customers.locale,
          merchant: merchants.name,
          merchantLocale: merchants.locale,
        })
        .from(cards)
        .innerJoin(customers, eq(customers.id, cards.customerId))
        .innerJoin(merchants, eq(merchants.id, cards.merchantId))
        .where(
          and(
            inArray(cards.id, [...byCard.keys()]),
            eq(cards.status, "active"),
            isNull(customers.deletedAt),
            isNotNull(customers.email),
            isNull(customers.emailOptOutAt),
          ),
        ),
    );
    const queue = [...rows];
    const worker = async () => {
      for (let row = queue.shift(); row; row = queue.shift()) {
        const notification = byCard.get(row.cardId) ?? null;
        if (!row.email || (template === "card_message" && !notification)) continue;
        try {
          const locale = isLocale(row.locale) ? row.locale : isLocale(row.merchantLocale) ? row.merchantLocale : DEFAULT_LOCALE;
          const session = { customerId: row.customerId, merchantId };
          const { subject, text } = renderEmail(
            template,
            {
              merchant: row.merchant,
              firstName: row.firstName,
              header: notification?.header ?? "",
              body: notification?.body ?? "",
              message: notification ? `\n\n${notification.body}` : "",
              cardUrl: cardLink(appUrl, row.cardId, await signCardResumeToken({ ...session, cardId: row.cardId })),
              unsubscribeUrl: unsubscribeLink(appUrl, await signUnsubscribeToken(session)),
            },
            locale,
          );
          await send(row.email, subject, text);
          report.sent++;
        } catch (error) {
          report.failed++;
          logError("card_email_failed", error, { merchantId });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  } catch (error) {
    logError("card_email_batch_failed", error, { merchantId });
  }
  return report;
}
