// Registre type d'événement → handler. Chaque handler est REJOUABLE sans risque : il peut être
// exécuté plusieurs fois pour le même événement (nouvel essai, bail expiré) avec le même résultat.
import type { z } from "zod";
import { unseal } from "@/lib/crypto/seal";
import { merchants } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { renderEmail, sendEmail } from "@/lib/messaging/email";
import { sendSms } from "@/lib/messaging/sms";
import { sendCardNotification } from "@/lib/notify/web-push";
import { renderSms } from "@/lib/messaging/templates";
import { pushAppleUpdate } from "@/lib/wallet/apple-updates";
import { deliverCampaignBatch } from "@/lib/wallet/campaigns";
import { storeCardMessage } from "@/lib/wallet/card-messages";
import { createGoogleCard, syncGoogleClass, updateGoogleCard, welcomeGoogleCard } from "@/lib/wallet/google-updates";
import { PermanentOutboxError } from "./errors";
import { outboxPayloadSchemas, type OutboxKind, type OutboxPayloads } from "./payloads";

export { PermanentOutboxError } from "./errors";

export type OutboxHandlerContext = { merchantId: string; eventId: number };

export type OutboxHandler<K extends OutboxKind> = {
  schema: z.ZodType<OutboxPayloads[K]>;
  run: (payload: OutboxPayloads[K], ctx: OutboxHandlerContext) => Promise<void>;
};
export type OutboxHandlers = { [K in OutboxKind]: OutboxHandler<K> };

const smsSend: OutboxHandler<"sms.send"> = {
  schema: outboxPayloadSchemas["sms.send"],
  run: async (payload, ctx) => {
    let secretVars: Record<string, string> = {};
    if (payload.sealed) {
      try {
        secretVars = JSON.parse(unseal(payload.sealed)) as Record<string, string>;
      } catch {
        throw new PermanentOutboxError("variables chiffrées illisibles (clé changée ?)");
      }
    }
    const merchantName = await withMerchant(ctx.merchantId, async (tx) => {
      const [merchant] = await tx.select({ name: merchants.name }).from(merchants);
      return merchant?.name ?? "FidéliPass";
    });
    const text = renderSms(payload.template, { merchant: merchantName, ...payload.vars, ...secretVars }, payload.locale);
    await sendSms(payload.phone, text, payload.template);
  },
};

// Apple : signal APNs à chaque iPhone abonné (carte expirée → abonnements supprimés après le signal),
// après avoir écrit le message automatique (« presque là », récompense) au dos de la carte.
// Google : solde complet, et message (notifié selon le quota) : presque là, récompense débloquée ou utilisée.
// Notification web (carte sans Wallet) en dernier : un nouvel essai après un échec Apple ou Google
// ne la renvoie pas (sendCardNotification ne lève jamais d'exception).
const walletUpdate: OutboxHandler<"wallet.update"> = {
  schema: outboxPayloadSchemas["wallet.update"],
  run: async (payload, ctx) => {
    const message =
      payload.reason === "reward" || payload.reason === "near_reward" ? await storeCardMessage(ctx.merchantId, payload.cardId, payload.reason) : null;
    await pushAppleUpdate(ctx.merchantId, payload.cardId, { removeRegistrationsAfter: payload.reason === "expire" });
    await updateGoogleCard(ctx.merchantId, payload.cardId, payload.reason, ctx.eventId);
    if (message) await sendCardNotification(ctx.merchantId, payload.cardId, { ...message, tag: payload.reason });
  },
};

// Design changé : chaque iPhone abonné recharge sa carte, chaque carte Google est mise à jour.
// Rejouable : un nouvel essai renvoie des signaux et des mises à jour identiques.
const walletRefresh: OutboxHandler<"wallet.refresh"> = {
  schema: outboxPayloadSchemas["wallet.refresh"],
  run: async (payload, ctx) => {
    for (const cardId of payload.cardIds) {
      await pushAppleUpdate(ctx.merchantId, cardId);
      await updateGoogleCard(ctx.merchantId, cardId, "design", ctx.eventId);
    }
  },
};

// Message de bienvenue : au dos de la carte Apple (« Actualité ») et dans la carte Google.
// Coupé par le patron (automatisations) : rien n'est envoyé.
const messageWelcome: OutboxHandler<"message.welcome"> = {
  schema: outboxPayloadSchemas["message.welcome"],
  run: async (payload, ctx) => {
    if ((await storeCardMessage(ctx.merchantId, payload.cardId, "welcome")) === null) return;
    await pushAppleUpdate(ctx.merchantId, payload.cardId);
    await welcomeGoogleCard(ctx.merchantId, payload.cardId, ctx.eventId);
  },
};

const googleCreate: OutboxHandler<"wallet.google.create"> = {
  schema: outboxPayloadSchemas["wallet.google.create"],
  run: (payload, ctx) => createGoogleCard(ctx.merchantId, payload.cardId),
};

const googleClass: OutboxHandler<"wallet.google.class"> = {
  schema: outboxPayloadSchemas["wallet.google.class"],
  run: (payload, ctx) => syncGoogleClass(ctx.merchantId, payload.programId),
};

const campaignBatch: OutboxHandler<"campaign.batch"> = {
  schema: outboxPayloadSchemas["campaign.batch"],
  run: async (payload, ctx) => {
    await deliverCampaignBatch(ctx.merchantId, payload.campaignId, payload.cardIds, undefined, { walletOnly: payload.walletOnly });
  },
};

const emailSend: OutboxHandler<"email.send"> = {
  schema: outboxPayloadSchemas["email.send"],
  run: async (payload) => {
    const { subject, text } = renderEmail(payload.template, payload.vars, payload.locale);
    await sendEmail(payload.to, subject, text);
  },
};

export const outboxHandlers: OutboxHandlers = {
  "wallet.update": walletUpdate,
  "wallet.google.create": googleCreate,
  "wallet.google.class": googleClass,
  "wallet.refresh": walletRefresh,
  "message.welcome": messageWelcome,
  "campaign.batch": campaignBatch,
  "sms.send": smsSend,
  "email.send": emailSend,
};
