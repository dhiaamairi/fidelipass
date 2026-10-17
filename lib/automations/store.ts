// Réglages des messages automatiques du commerce (merchants.automations), toujours dans
// withMerchant (RLS). Les automatisations Pro ne partent que si l'offre les comprend.
import { eq } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import type { Plan } from "@/lib/billing/stripe";
import { auditLogs, merchants } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { customizedKinds, mergeAutomations, parseAutomations, PRO_AUTOMATIONS, type AutomationKind, type Automations } from "./settings";

export function automationAllowed(plan: Plan, kind: AutomationKind): boolean {
  return !PRO_AUTOMATIONS.includes(kind) || planHas(plan, "automations");
}

async function readStored(tx: Tx): Promise<{ raw: unknown; merchantLocale: Locale }> {
  const [row] = await tx.select({ automations: merchants.automations, locale: merchants.locale }).from(merchants);
  return { raw: row?.automations, merchantLocale: isLocale(row?.locale) ? row.locale : DEFAULT_LOCALE };
}

// Réglages affichés au patron : textes proposés dans la langue de son tableau de bord.
export async function getAutomations(merchantId: string, locale: Locale): Promise<{ settings: Automations; plan: Plan; locked: AutomationKind[] }> {
  return withMerchant(merchantId, async (tx) => {
    const plan = await merchantPlanWithinTx(tx);
    const { raw } = await readStored(tx);
    return { settings: parseAutomations(raw, locale), plan, locked: PRO_AUTOMATIONS.filter((kind) => !automationAllowed(plan, kind)) };
  });
}

export async function updateAutomations(merchantId: string, userId: string, changes: Partial<Automations>, locale: Locale): Promise<Automations> {
  return withMerchant(merchantId, async (tx) => {
    const plan = await merchantPlanWithinTx(tx);
    const kinds = Object.keys(changes) as AutomationKind[];
    if (kinds.some((kind) => !automationAllowed(plan, kind))) throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
    const next = mergeAutomations((await readStored(tx)).raw, changes);
    await tx.update(merchants).set({ automations: next }).where(eq(merchants.id, merchantId));
    await tx.insert(auditLogs).values({
      merchantId,
      actor: `owner:${userId}`,
      action: "automations.update",
      target: `merchant:${merchantId}`,
      metadata: { kinds },
    });
    return parseAutomations(next, locale);
  });
}

// Réglage d'un message au moment de l'envoyer : null s'il est coupé ou hors de l'offre.
// `locale` : langue dans laquelle remplir le message. Texte proposé : celle du client (si connue),
// texte réécrit par le patron : celle du commerce.
export async function activeAutomationWithinTx<K extends AutomationKind>(
  tx: Tx,
  kind: K,
  customerLocale?: string | null,
): Promise<(Automations[K] & { locale: Locale }) | null> {
  const { raw, merchantLocale } = await readStored(tx);
  const locale = customizedKinds(raw).includes(kind) || !isLocale(customerLocale) ? merchantLocale : customerLocale;
  const settings = parseAutomations(raw, locale)[kind];
  if (!settings.enabled) return null;
  return automationAllowed(await merchantPlanWithinTx(tx), kind) ? { ...settings, locale } : null;
}
