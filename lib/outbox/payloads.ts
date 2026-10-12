// Contenu de chaque type d'événement outbox (SPEC §7.3) : schémas Zod, source unique des types.
// Règle : un handler reçoit de quoi identifier l'état à envoyer, jamais un delta (« +1 »).
import { z } from "zod";

export const walletUpdateReasons = ["earn", "reward", "redeem", "void", "adjust", "expire"] as const;

export const outboxPayloadSchemas = {
  "wallet.update": z.object({ cardId: z.uuid(), reason: z.enum(walletUpdateReasons) }),
  "wallet.google.create": z.object({ cardId: z.uuid() }),
  "wallet.google.class": z.object({ programId: z.uuid() }),
  "message.welcome": z.object({ cardId: z.uuid() }),
  "campaign.batch": z.object({ campaignId: z.uuid(), cardIds: z.array(z.uuid()).max(100) }),
  // `sealed` : variables sensibles (code SMS) chiffrées, jamais en clair dans la base.
  "sms.send": z.object({
    phone: z.string(),
    template: z.string(),
    vars: z.record(z.string(), z.string()),
    sealed: z.string().optional(),
  }),
  "email.send": z.object({ to: z.string(), template: z.string(), vars: z.record(z.string(), z.string()) }),
} as const;

export type OutboxKind = keyof typeof outboxPayloadSchemas;
export type OutboxPayloads = { [K in OutboxKind]: z.infer<(typeof outboxPayloadSchemas)[K]> };
export type WalletUpdateReason = (typeof walletUpdateReasons)[number];

export function isOutboxKind(kind: string): kind is OutboxKind {
  return Object.hasOwn(outboxPayloadSchemas, kind);
}
