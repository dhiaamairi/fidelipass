// À appeler dans la transaction qui crée ou modifie un programme (nom, design, logo) :
// la classe Google Wallet correspondante est créée ou mise à jour par l'outbox (SPEC §7.3).
// `refreshCards` : le changement se voit sur les cartes déjà installées ; elles sont toutes
// marquées modifiées (Apple ne recharge une carte que si sa date avance) puis redessinées.
import { and, eq, sql } from "drizzle-orm";
import { cards } from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tenant";
import { enqueueOutbox } from "@/lib/outbox/enqueue";

const REFRESH_BATCH = 100;

export async function notifyProgramChanged(tx: Tx, programId: string, options: { refreshCards?: boolean } = {}): Promise<void> {
  await enqueueOutbox(tx, "wallet.google.class", { programId });
  if (!options.refreshCards) return;
  const touched = await tx
    .update(cards)
    .set({ updatedAt: sql`now()` })
    .where(and(eq(cards.programId, programId), eq(cards.status, "active")))
    .returning({ id: cards.id });
  for (let i = 0; i < touched.length; i += REFRESH_BATCH) {
    await enqueueOutbox(tx, "wallet.refresh", { cardIds: touched.slice(i, i + REFRESH_BATCH).map((c) => c.id) });
  }
}
