// Notifications web de la carte (sans Wallet) : envoi gratuit par le service de notifications du
// navigateur (protocole Web Push, clés VAPID). Appelé à la FIN des handlers outbox, après Apple et
// Google : un nouvel essai d'un handler (échec Apple ou Google) ne renvoie donc pas la notification.
// Ne lève jamais d'exception : un échec est journalisé (sans l'adresse d'abonnement, qui identifie
// l'appareil), un abonnement expiré ou révoqué (404, 410) est supprimé.
import { and, eq, inArray } from "drizzle-orm";
import webpush from "web-push";
import { merchants, pushSubscriptions } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { logError } from "@/lib/log";

// Message de la carte (titre et texte réglés par le patron) ; `tag` regroupe les messages du même genre.
export type CardNotification = { header: string; body: string; tag: string };
export type PushTarget = { endpoint: string; keys: { p256dh: string; auth: string } };
// Envoi d'un message chiffré à un abonnement : code HTTP du service de notifications.
export type WebPushSend = (target: PushTarget, payload: string, options: { ttlSeconds: number; topic: string }) => Promise<number>;

const TTL_SECONDS = 24 * 60 * 60; // téléphone éteint plus d'un jour : le message n'a plus d'intérêt
const CONCURRENCY = 10;
const GONE = new Set([404, 410]);

export function webPushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
}

// Clé publique transmise au navigateur pour s'abonner ; null : notifications web non branchées.
export function webPushPublicKey(): string | null {
  return webPushConfigured() ? (process.env.VAPID_PUBLIC_KEY ?? null) : null;
}

export function createWebPushSend(): WebPushSend {
  return async (target, payload, options) => {
    try {
      const result = await webpush.sendNotification(target, payload, {
        vapidDetails: {
          subject: process.env.VAPID_SUBJECT ?? "",
          publicKey: process.env.VAPID_PUBLIC_KEY ?? "",
          privateKey: process.env.VAPID_PRIVATE_KEY ?? "",
        },
        TTL: options.ttlSeconds,
        topic: options.topic,
        urgency: "normal",
        contentEncoding: "aes128gcm",
        timeout: 10_000,
      });
      return result.statusCode;
    } catch (error) {
      if (error instanceof webpush.WebPushError) return error.statusCode;
      throw error;
    }
  };
}

// Identifiant de regroupement : un nouveau message du même genre remplace l'ancien non encore
// distribué (32 caractères au plus, alphabet base64 « URL »).
export function pushTopic(tag: string): string {
  return tag.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 32);
}

// Contenu lu par public/card-sw.js : le nom du commerce en titre (le client peut avoir plusieurs
// cartes), le message en texte, le regroupement et la carte à ouvrir au toucher.
export function pushPayload(cardId: string, merchantName: string, notification: CardNotification): string {
  return JSON.stringify({
    title: merchantName,
    body: `${notification.header}
${notification.body}`,
    tag: notification.tag,
    url: `/c/${cardId}`,
  });
}

export async function sendCardNotifications(
  merchantId: string,
  items: { cardId: string; notification: CardNotification }[],
  send: WebPushSend = createWebPushSend(),
): Promise<{ sent: number; removed: number; failed: number }> {
  const report = { sent: 0, removed: 0, failed: 0 };
  if (!webPushConfigured() || items.length === 0) return report;
  try {
    const byCard = new Map(items.map((item) => [item.cardId, item.notification]));
    const { merchantName, subscriptions } = await withMerchant(merchantId, async (tx) => {
      const [merchant] = await tx.select({ name: merchants.name }).from(merchants);
      const rows = await tx
        .select({ id: pushSubscriptions.id, cardId: pushSubscriptions.cardId, endpoint: pushSubscriptions.endpoint, p256dh: pushSubscriptions.p256dh, auth: pushSubscriptions.auth })
        .from(pushSubscriptions)
        .where(inArray(pushSubscriptions.cardId, [...byCard.keys()]));
      return { merchantName: merchant?.name ?? "", subscriptions: rows };
    });
    const gone: string[] = [];
    const queue = [...subscriptions];
    const worker = async () => {
      for (let sub = queue.shift(); sub; sub = queue.shift()) {
        const notification = byCard.get(sub.cardId);
        if (!notification) continue;
        try {
          const status = await send(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            pushPayload(sub.cardId, merchantName, notification),
            { ttlSeconds: TTL_SECONDS, topic: pushTopic(notification.tag) },
          );
          if (status >= 200 && status < 300) report.sent++;
          else if (GONE.has(status)) gone.push(sub.id);
          else {
            report.failed++;
            logError("web_push_rejected", `HTTP ${status}`, { merchantId, status });
          }
        } catch (error) {
          report.failed++;
          logError("web_push_failed", error, { merchantId });
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
    if (gone.length > 0) {
      await withMerchant(merchantId, (tx) => tx.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone)));
      report.removed = gone.length;
    }
  } catch (error) {
    logError("web_push_batch_failed", error, { merchantId });
  }
  return report;
}

export async function sendCardNotification(
  merchantId: string,
  cardId: string,
  notification: CardNotification,
  send?: WebPushSend,
): Promise<{ sent: number; removed: number; failed: number }> {
  return sendCardNotifications(merchantId, [{ cardId, notification }], send);
}

// Services de notifications des navigateurs : le serveur n'envoie qu'à eux (une adresse
// d'abonnement fournie par le navigateur ne doit pas lui faire appeler n'importe quel site).
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^web\.push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  return url.protocol === "https:" && url.port === "" && PUSH_HOSTS.some((host) => host.test(url.hostname));
}

// Abonnement du navigateur à une carte : rejouable, la même adresse met à jour les clés.
// L'appelant a vérifié que la carte appartient au client et qu'elle est active.
export async function upsertPushSubscription(tx: Tx, merchantId: string, cardId: string, subscription: PushTarget): Promise<void> {
  await tx
    .insert(pushSubscriptions)
    .values({ merchantId, cardId, endpoint: subscription.endpoint, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth })
    .onConflictDoUpdate({
      target: [pushSubscriptions.cardId, pushSubscriptions.endpoint],
      set: { p256dh: subscription.keys.p256dh, auth: subscription.keys.auth },
    });
}

export async function deletePushSubscription(tx: Tx, cardId: string, endpoint: string): Promise<void> {
  await tx.delete(pushSubscriptions).where(and(eq(pushSubscriptions.cardId, cardId), eq(pushSubscriptions.endpoint, endpoint)));
}
