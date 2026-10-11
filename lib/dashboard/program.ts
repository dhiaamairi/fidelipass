// Programme de fidélité du commerce (SPEC §6.4). Modifier `goal` ne touche JAMAIS cards.goal :
// seules les nouvelles cartes prennent le nouvel objectif (CLAUDE.md règle 7).
import { asc, eq } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { auditLogs, programs } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { notifyProgramChanged } from "@/lib/loyalty/programs";

const programColumns = {
  id: programs.id,
  name: programs.name,
  type: programs.type,
  goal: programs.goal,
  pointsPerUnit: programs.pointsPerUnit,
  welcomeStamps: programs.welcomeStamps,
  cooldownMinutes: programs.cooldownMinutes,
  maxPerDay: programs.maxPerDay,
  rewardLabel: programs.rewardLabel,
  design: programs.design,
};

async function activeProgramId(tx: Tx): Promise<string> {
  const [program] = await tx
    .select({ id: programs.id })
    .from(programs)
    .where(eq(programs.active, true))
    .orderBy(asc(programs.createdAt))
    .limit(1);
  if (!program) throw new ApiError(404, "MERCHANT_NOT_FOUND");
  return program.id;
}

export async function getProgram(merchantId: string) {
  return withMerchant(merchantId, async (tx) => {
    const [program] = await tx.select(programColumns).from(programs).where(eq(programs.id, await activeProgramId(tx)));
    return program;
  });
}

export type ProgramChanges = Partial<{
  name: string;
  goal: number;
  pointsPerUnit: string;
  welcomeStamps: number;
  cooldownMinutes: number;
  maxPerDay: number;
  rewardLabel: string;
  design: { bg?: string; fg?: string; label?: string; rulesText?: string };
}>;

// Le type (tampons/points) ne change pas : les cartes en cours deviendraient incohérentes.
export async function updateProgram(merchantId: string, changes: ProgramChanges, userId: string) {
  return withMerchant(merchantId, async (tx) => {
    const id = await activeProgramId(tx);
    const [program] = await tx.update(programs).set(changes).where(eq(programs.id, id)).returning(programColumns);
    await notifyProgramChanged(tx, id); // nom, design, récompense : la classe Google suit
    await tx.insert(auditLogs).values({
      merchantId,
      actor: `owner:${userId}`,
      action: "program.update",
      target: `program:${id}`,
      metadata: { fields: Object.keys(changes) },
    });
    return program;
  });
}
