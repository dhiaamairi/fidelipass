// À appeler dans la transaction qui crée ou modifie un programme (nom, design, logo) :
// la classe Google Wallet correspondante est créée ou mise à jour par l'outbox (SPEC §7.3).
import type { Tx } from "@/lib/db/tenant";
import { enqueueOutbox } from "@/lib/outbox/enqueue";

export async function notifyProgramChanged(tx: Tx, programId: string): Promise<void> {
  await enqueueOutbox(tx, "wallet.google.class", { programId });
}
