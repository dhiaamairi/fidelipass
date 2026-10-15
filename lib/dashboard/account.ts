// Création du compte commerçant après le premier lien magique (SPEC §6.4).
import { randomBytes, randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { OwnerUser } from "@/lib/auth/owner";
import { effectivePlan, planFeatures, STAFF_LIMIT } from "@/lib/billing/plans";
import { integrationStatus } from "@/lib/system/integrations";
import { findMerchantByOwnerUserId, findMerchantBySlug } from "@/lib/db/admin";
import { isUniqueViolation } from "@/lib/db/errors";
import { auditLogs, merchants, programs, stores, subscriptions } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { notifyProgramChanged } from "@/lib/loyalty/programs";

export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}

async function availableSlug(base: string): Promise<string> {
  const root = base || "commerce";
  if (!(await findMerchantBySlug(root))) return root;
  for (let i = 0; i < 5; i++) {
    const candidate = `${root}-${randomBytes(2).toString("hex")}`;
    if (!(await findMerchantBySlug(candidate))) return candidate;
  }
  throw new Error("aucun slug disponible");
}

export type AccountInput = {
  merchantName: string;
  slug?: string;
  storeName?: string;
  address?: string;
  rewardLabel: string;
  goal: number;
};

// Idempotent : un propriétaire qui a déjà son commerce le retrouve (status 'existing').
export async function createMerchantAccount(
  user: OwnerUser,
  input: AccountInput,
): Promise<{ merchantId: string; slug: string; status: "created" | "existing" }> {
  const existing = await findMerchantByOwnerUserId(user.id);
  if (existing) {
    const slug = await withMerchant(existing.merchantId, async (tx) => (await tx.select({ slug: merchants.slug }).from(merchants))[0]?.slug ?? "");
    return { merchantId: existing.merchantId, slug, status: "existing" };
  }
  if (!user.email) throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "email", message: "Email du compte manquant" }] });

  const requested = input.slug ? slugify(input.slug) : slugify(input.merchantName);
  if (input.slug && (await findMerchantBySlug(requested))) {
    throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "slug", message: "Adresse déjà prise" }] });
  }
  const slug = input.slug ? requested : await availableSlug(requested);
  // L'identifiant est connu AVANT l'insertion : la politique RLS de merchants l'exige.
  const merchantId = randomUUID();
  try {
    await withMerchant(merchantId, async (tx) => {
      await tx.insert(merchants).values({
        id: merchantId,
        name: input.merchantName,
        slug,
        ownerUserId: user.id,
        ownerEmail: user.email ?? "",
      });
      await tx.insert(stores).values({ merchantId, name: input.storeName ?? input.merchantName, address: input.address ?? null });
      const [program] = await tx
        .insert(programs)
        .values({ merchantId, name: "Carte de fidélité", type: "stamps", goal: input.goal, rewardLabel: input.rewardLabel, welcomeStamps: 1 })
        .returning({ id: programs.id });
      if (!program) throw new Error("programme non créé");
      await notifyProgramChanged(tx, program.id);
    });
  } catch (error) {
    if (isUniqueViolation(error, "merchants_slug_unique")) {
      throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "slug", message: "Adresse déjà prise" }] });
    }
    throw error;
  }
  return { merchantId, slug, status: "created" };
}

export async function getAccount(merchantId: string) {
  return withMerchant(merchantId, async (tx) => {
    const [merchant] = await tx
      .select({ id: merchants.id, name: merchants.name, slug: merchants.slug, ownerEmail: merchants.ownerEmail, logoUrl: merchants.logoUrl })
      .from(merchants);
    const [subscription] = await tx
      .select({
        plan: subscriptions.plan,
        interval: subscriptions.interval,
        status: subscriptions.status,
        currentPeriodEnd: subscriptions.currentPeriodEnd,
        trialEnd: subscriptions.trialEnd,
      })
      .from(subscriptions);
    // Offre en vigueur et ce qu'elle comprend : le tableau de bord affiche les fonctions Pro verrouillées.
    const plan = effectivePlan(subscription);
    return {
      merchant,
      subscription: subscription ?? null,
      plan,
      features: planFeatures(plan),
      staffLimit: STAFF_LIMIT[plan],
      // Services extérieurs branchés ou non : le tableau de bord ne promet rien qui ne peut pas marcher.
      integrations: integrationStatus(),
    };
  });
}

// Infos du commerce (dossier initial §9, « Paramètres ») : nom affiché sur les cartes et email qui
// reçoit le rapport du lundi. Le slug ne change pas : il est imprimé sur les affiches QR.
export async function updateMerchant(merchantId: string, userId: string, changes: { name?: string; ownerEmail?: string }) {
  return withMerchant(merchantId, async (tx) => {
    const [before] = await tx.select({ name: merchants.name, ownerEmail: merchants.ownerEmail }).from(merchants);
    if (!before) throw new ApiError(404, "MERCHANT_NOT_FOUND");
    const next = { name: changes.name ?? before.name, ownerEmail: changes.ownerEmail ?? before.ownerEmail };
    await tx.update(merchants).set(next).where(eq(merchants.id, merchantId));
    if (next.name !== before.name) {
      // Le nom est sur toutes les cartes (Apple : organisation et logo ; Google : la classe).
      const [program] = await tx.select({ id: programs.id }).from(programs).where(eq(programs.active, true)).orderBy(asc(programs.createdAt)).limit(1);
      if (program) await notifyProgramChanged(tx, program.id, { refreshCards: true });
    }
    await tx.insert(auditLogs).values({
      merchantId,
      actor: `owner:${userId}`,
      action: "merchant.update",
      target: `merchant:${merchantId}`,
      metadata: { name: next.name !== before.name, ownerEmail: next.ownerEmail !== before.ownerEmail },
    });
    return next;
  });
}
