// Registre type d'événement → handler. Chaque handler est REJOUABLE sans risque : il peut être
// exécuté plusieurs fois pour le même événement (nouvel essai, bail expiré) avec le même résultat.
import type { z } from "zod";
import { logInfo } from "@/lib/log";
import { outboxPayloadSchemas, type OutboxKind, type OutboxPayloads } from "./payloads";

export type OutboxHandlerContext = { merchantId: string; eventId: number };

export type OutboxHandler<K extends OutboxKind> = {
  schema: z.ZodType<OutboxPayloads[K]>;
  run: (payload: OutboxPayloads[K], ctx: OutboxHandlerContext) => Promise<void>;
};
export type OutboxHandlers = { [K in OutboxKind]: OutboxHandler<K> };

// Échec définitif (contenu invalide, type inconnu…) : inutile de réessayer.
export class PermanentOutboxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermanentOutboxError";
  }
}

// Provisoire : journalise sans le contenu (qui peut contenir un téléphone). Branché aux étapes 5 à 8.
function stub<K extends OutboxKind>(kind: K): OutboxHandler<K> {
  return {
    schema: outboxPayloadSchemas[kind] as unknown as z.ZodType<OutboxPayloads[K]>,
    run: async (_payload, ctx) => logInfo("outbox_stub", { kind, eventId: ctx.eventId, merchantId: ctx.merchantId }),
  };
}

export const outboxHandlers: OutboxHandlers = {
  "wallet.update": stub("wallet.update"),
  "wallet.google.create": stub("wallet.google.create"),
  "wallet.google.class": stub("wallet.google.class"),
  "message.welcome": stub("message.welcome"),
  "campaign.batch": stub("campaign.batch"),
  "sms.send": stub("sms.send"),
  "email.send": stub("email.send"),
};
