// Programme de fidélité du commerce (SPEC §6.4). Modifier `goal` ne touche JAMAIS cards.goal :
// seules les nouvelles cartes prennent le nouvel objectif (CLAUDE.md règle 7).
import { asc, eq } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import { parseCardDesign, type CardDesign } from "@/lib/card-design/schema";
import { assertDesignMedia } from "@/lib/dashboard/media";
import { auditLogs, programs } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { parseBonusRules, type BonusRule } from "@/lib/loyalty/bonus";
import { notifyProgramChanged } from "@/lib/loyalty/programs";

const programColumns = {
  id: programs.id,
  name: programs.name,
  type: programs.type,
  goal: programs.goal,
  pointsPerUnit: programs.pointsPerUnit,
  welcomeStamps: programs.welcomeStamps,
  referralEnabled: programs.referralEnabled,
  referralBonus: programs.referralBonus,
  askAmount: programs.askAmount,
  cooldownMinutes: programs.cooldownMinutes,
  maxPerDay: programs.maxPerDay,
  rewardLabel: programs.rewardLabel,
  design: programs.design,
  bonusRules: programs.bonusRules,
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

// Le design est toujours renvoyé complet et au format actuel (v2), même s'il a été stocké avant ;
// les règles bonus illisibles sont écartées.
function withParsedDesign<T extends { design: unknown; bonusRules: unknown }>(program: T | undefined) {
  return program && { ...program, design: parseCardDesign(program.design), bonusRules: parseBonusRules(program.bonusRules) };
}

export async function getProgram(merchantId: string) {
  return withMerchant(merchantId, async (tx) => {
    const [program] = await tx.select(programColumns).from(programs).where(eq(programs.id, await activeProgramId(tx)));
    return withParsedDesign(program);
  });
}

export type ProgramChanges = Partial<{
  name: string;
  goal: number;
  pointsPerUnit: string;
  welcomeStamps: number;
  referralEnabled: boolean;
  referralBonus: number;
  askAmount: boolean;
  cooldownMinutes: number;
  maxPerDay: number;
  rewardLabel: string;
  design: CardDesign;
  bonusRules: BonusRule[];
}>;

// Le type (tampons/points) ne change pas : les cartes en cours deviendraient incohérentes.
export async function updateProgram(merchantId: string, changes: ProgramChanges, userId: string) {
  return withMerchant(merchantId, async (tx) => {
    const id = await activeProgramId(tx);
    if (changes.design) await assertDesignMedia(tx, changes.design);
    // Options de l'offre Pro : parrainage, montant au comptoir pour le chiffre d'affaires. Les couper
    // reste toujours possible.
    if (changes.referralEnabled === true || changes.askAmount === true) {
      const plan = await merchantPlanWithinTx(tx);
      if ((changes.referralEnabled === true && !planHas(plan, "referral")) || (changes.askAmount === true && !planHas(plan, "revenue"))) {
        throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
      }
    }
    const [program] = await tx.update(programs).set(changes).where(eq(programs.id, id)).returning(programColumns);
    // Tampons de bienvenue au moins égaux à l'objectif : la récompense serait acquise dès l'inscription.
    // Vérifié après la mise à jour (l'un des deux peut changer seul) ; l'erreur annule la transaction.
    if (program && program.welcomeStamps >= program.goal) {
      throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "welcomeStamps", message: validationKey("welcomeBelowGoal") }] });
    }
    // Nom, design, récompense ou bonus : visibles sur les cartes déjà installées, toutes rafraîchies.
    const visible = changes.design !== undefined || changes.name !== undefined || changes.rewardLabel !== undefined || changes.bonusRules !== undefined;
    await notifyProgramChanged(tx, id, { refreshCards: visible });
    await tx.insert(auditLogs).values({
      merchantId,
      actor: `owner:${userId}`,
      action: "program.update",
      target: `program:${id}`,
      metadata: { fields: Object.keys(changes) },
    });
    return withParsedDesign(program);
  });
}
