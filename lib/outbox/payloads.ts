// Contenu de chaque type d'événement outbox (SPEC §7.3) : schémas Zod, source unique des types.
// Règle : un handler reçoit de quoi identifier l'état à envoyer, jamais un delta (« +1 »).
import { z } from "zod";
import { LOCALES } from "@/lib/i18n/config";

// Langue du message (client pour un SMS, commerce pour un email) ; absente dans les anciens
// événements : français.
const locale = z.enum(LOCALES).optional();

export const walletUpdateReasons = ["earn", "near_reward", "reward", "redeem", "void", "adjust", "expire", "design", "referral"] as const;

export const outboxPayloadSchemas = {
  "wallet.update": z.object({ cardId: z.uuid(), reason: z.enum(walletUpdateReasons) }),
  "wallet.google.create": z.object({ cardId: z.uuid() }),
  "wallet.google.class": z.object({ programId: z.uuid() }),
  // Design du programme changé : cartes déjà installées à redessiner, par lots de 100.
  "wallet.refresh": z.object({ cardIds: z.array(z.uuid()).min(1).max(100) }),
  "message.welcome": z.object({ cardId: z.uuid() }),
  // walletOnly : lot reporté faute de quota Google (la notification web est déjà partie).
  "campaign.batch": z.object({ campaignId: z.uuid(), cardIds: z.array(z.uuid()).max(100), walletOnly: z.boolean().optional() }),
  // `sealed` : variables sensibles (code SMS) chiffrées, jamais en clair dans la base.
  "sms.send": z.object({
    phone: z.string(),
    template: z.string(),
    vars: z.record(z.string(), z.string()),
    sealed: z.string().optional(),
    locale,
  }),
  "email.send": z.object({ to: z.string(), template: z.string(), vars: z.record(z.string(), z.string()), sealed: z.string().optional(), locale }),
} as const;

export type OutboxKind = keyof typeof outboxPayloadSchemas;
export type OutboxPayloads = { [K in OutboxKind]: z.infer<(typeof outboxPayloadSchemas)[K]> };
export type WalletUpdateReason = (typeof walletUpdateReasons)[number];

export function isOutboxKind(kind: string): kind is OutboxKind {
  return Object.hasOwn(outboxPayloadSchemas, kind);
}
