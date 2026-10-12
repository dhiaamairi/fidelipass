// Écriture dans l'outbox (SPEC §7.1) : TOUJOURS avec la transaction de l'opération métier,
// jamais d'appel externe ici. Le merchant_id est celui du contexte posé par withMerchant.
import { sql } from "drizzle-orm";
import { outboxEvents } from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tenant";
import type { OutboxKind, OutboxPayloads } from "./payloads";

export type { OutboxKind, OutboxPayloads, WalletUpdateReason } from "./payloads";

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
