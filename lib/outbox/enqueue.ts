// Écriture dans l'outbox (SPEC §7.1) : TOUJOURS avec la transaction de l'opération métier,
// jamais d'appel externe ici. Le merchant_id est celui du contexte posé par withMerchant.
import { sql } from "drizzle-orm";
import { outboxEvents } from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tenant";

export type WalletUpdateReason = "earn" | "reward" | "redeem" | "void" | "adjust" | "expire";

// Types d'événements du MVP (SPEC §7.3) et leur contenu. Chaque handler renvoie l'état complet,
// jamais « +1 » : le contenu identifie quoi mettre à jour, pas de quel delta.
export type OutboxPayloads = {
  "wallet.update": { cardId: string; reason: WalletUpdateReason };
  "wallet.google.create": { cardId: string };
  "wallet.google.class": { programId: string };
  "message.welcome": { cardId: string };
  "campaign.batch": { campaignId: string; cardIds: string[] };
  "sms.send": { phone: string; template: string; vars: Record<string, string> };
  "email.send": { to: string; template: string; vars: Record<string, string> };
};
export type OutboxKind = keyof OutboxPayloads;

export async function enqueueOutbox<K extends OutboxKind>(
  tx: Tx,
  kind: K,
  payload: OutboxPayloads[K],
  options: { runAt?: Date } = {},
): Promise<void> {
  await tx.insert(outboxEvents).values({
    merchantId: sql`current_setting('app.merchant_id')::uuid`,
    kind,
    payload,
    ...(options.runAt ? { nextRunAt: options.runAt } : {}),
  });
}
