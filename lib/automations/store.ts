// Réglages des messages automatiques du commerce (merchants.automations), toujours dans
// withMerchant (RLS). Les automatisations Pro ne partent que si l'offre les comprend.
import { eq } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import type { Plan } from "@/lib/billing/stripe";
import { auditLogs, merchants } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { parseAutomations, PRO_AUTOMATIONS, type AutomationKind, type Automations } from "./settings";

export function automationAllowed(plan: Plan, kind: AutomationKind): boolean {
  return !PRO_AUTOMATIONS.includes(kind) || planHas(plan, "automations");
}

async function readSettings(tx: Tx): Promise<Automations> {
  const [row] = await tx.select({ automations: merchants.automations }).from(merchants);
  return parseAutomations(row?.automations);
}

export async function getAutomations(merchantId: string): Promise<{ settings: Automations; plan: Plan; locked: AutomationKind[] }> {
  return withMerchant(merchantId, async (tx) => {
    const plan = await merchantPlanWithinTx(tx);
    return { settings: await readSettings(tx), plan, locked: PRO_AUTOMATIONS.filter((kind) => !automationAllowed(plan, kind)) };
  });
}

export async function updateAutomations(merchantId: string, userId: string, changes: Partial<Automations>): Promise<Automations> {
  return withMerchant(merchantId, async (tx) => {
    const plan = await merchantPlanWithinTx(tx);
    const kinds = Object.keys(changes) as AutomationKind[];
    if (kinds.some((kind) => !automationAllowed(plan, kind))) throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
    const next = { ...(await readSettings(tx)), ...changes };
    await tx.update(merchants).set({ automations: next }).where(eq(merchants.id, merchantId));
    await tx.insert(auditLogs).values({
      merchantId,
      actor: `owner:${userId}`,
      action: "automations.update",
      target: `merchant:${merchantId}`,
      metadata: { kinds },
    });
    return next;
  });
}

// Réglage d'un message au moment de l'envoyer : null s'il est coupé ou hors de l'offre.
export async function activeAutomationWithinTx<K extends AutomationKind>(tx: Tx, kind: K): Promise<Automations[K] | null> {
  const settings = (await readSettings(tx))[kind];
  if (!settings.enabled) return null;
  return automationAllowed(await merchantPlanWithinTx(tx), kind) ? settings : null;
}
