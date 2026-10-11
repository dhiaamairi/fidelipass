// Registre type d'événement → handler. Chaque handler est REJOUABLE sans risque : il peut être
// exécuté plusieurs fois pour le même événement (nouvel essai, bail expiré) avec le même résultat.
import type { z } from "zod";
import { unseal } from "@/lib/crypto/seal";
import { merchants } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { logInfo } from "@/lib/log";
import { sendSms } from "@/lib/messaging/sms";
import { renderSms } from "@/lib/messaging/templates";
import { PermanentOutboxError } from "./errors";
import { outboxPayloadSchemas, type OutboxKind, type OutboxPayloads } from "./payloads";

export { PermanentOutboxError } from "./errors";

export type OutboxHandlerContext = { merchantId: string; eventId: number };

export type OutboxHandler<K extends OutboxKind> = {
  schema: z.ZodType<OutboxPayloads[K]>;
  run: (payload: OutboxPayloads[K], ctx: OutboxHandlerContext) => Promise<void>;
};
export type OutboxHandlers = { [K in OutboxKind]: OutboxHandler<K> };

// Provisoire : journalise sans le contenu (qui peut contenir un téléphone).
function stub<K extends OutboxKind>(kind: K): OutboxHandler<K> {
  return {
    schema: outboxPayloadSchemas[kind] as unknown as z.ZodType<OutboxPayloads[K]>,
    run: async (_payload, ctx) => logInfo("outbox_stub", { kind, eventId: ctx.eventId, merchantId: ctx.merchantId }),
  };
}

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
    const text = renderSms(payload.template, { merchant: merchantName, ...payload.vars, ...secretVars });
    await sendSms(payload.phone, text, payload.template);
  },
};

export const outboxHandlers: OutboxHandlers = {
  "wallet.update": stub("wallet.update"), // étapes 6 (Apple) et 7 (Google)
  "wallet.google.create": stub("wallet.google.create"), // étape 7
  "wallet.google.class": stub("wallet.google.class"), // étape 7
  "message.welcome": stub("message.welcome"), // étapes 6 et 7
  "campaign.batch": stub("campaign.batch"), // campagnes (tableau de bord)
  "sms.send": smsSend,
  "email.send": stub("email.send"), // étape 8
};
