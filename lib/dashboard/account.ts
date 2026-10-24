// Création du compte commerçant après le premier lien magique (SPEC §6.4).
import { randomBytes, randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import type { OwnerUser } from "@/lib/auth/owner";
import { effectivePlan, planFeatures, STAFF_LIMIT } from "@/lib/billing/plans";
import { merchantAccessWithinTx } from "@/lib/billing/subscription";
import { integrationStatus } from "@/lib/system/integrations";
import { findMerchantByOwnerUserId, findMerchantBySlug } from "@/lib/db/admin";
import { isUniqueViolation } from "@/lib/db/errors";
import { auditLogs, merchants, programs, stores, subscriptions } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { translator } from "@/lib/i18n/catalog";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n/config";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import { TERMS_VERSION } from "@/lib/legal/entity";
import { notifyProgramChanged } from "@/lib/loyalty/programs";
import { SLUG_PATTERN, slugify } from "@/lib/slug";
import { kindDesign, type BusinessKind } from "./business-kinds";

// Adresses déjà prises par l'application : préfixes de langue (/en, /it…) et pages de FidéliPass.
const RESERVED_SLUGS = new Set<string>([
  ...LOCALES,
  ...Object.values(LEGAL_DOCS).map((path) => path.slice(1)),
  "c",
  "g", // cartes cadeaux : /g/{slug}/{code}
  "q",
  "counter",
  "dashboard",
  "desinscription",
  "api",
  "auth",
  "aide",
  "tarifs",
  "admin",
]);

async function slugTaken(slug: string): Promise<boolean> {
  return RESERVED_SLUGS.has(slug) || (await findMerchantBySlug(slug)) !== null;
}

// Suffixe lisible d'abord (barbier-du-centre-2…), puis aléatoire. La racine est raccourcie pour que
// l'adresse suffixée tienne dans les 48 caractères.
const withSuffix = (root: string, suffix: string) => `${root.slice(0, 47 - suffix.length).replace(/-+$/g, "")}-${suffix}`;

async function availableSlug(base: string): Promise<string> {
  const root = base || "commerce";
  if (!(await slugTaken(root))) return root;
  for (let n = 2; n <= 9; n++) {
    const candidate = withSuffix(root, String(n));
    if (!(await slugTaken(candidate))) return candidate;
  }
  for (let i = 0; i < 5; i++) {
    const candidate = withSuffix(root, randomBytes(2).toString("hex"));
    if (!(await slugTaken(candidate))) return candidate;
  }
  throw new Error("aucun slug disponible");
}

export type SlugCheck = { slug: string; available: boolean; reason: "invalid" | "reserved" | "taken" | null; suggestion: string | null };

// Vérification pendant la saisie (formulaire de création) : l'adresse est-elle libre, et sinon
// laquelle proposer. La création revérifie : deux patrons peuvent viser la même adresse en même temps.
export async function checkSlug(value: string): Promise<SlugCheck> {
  const slug = slugify(value);
  if (!SLUG_PATTERN.test(slug)) return { slug, available: false, reason: "invalid", suggestion: null };
  const reason = RESERVED_SLUGS.has(slug) ? "reserved" : (await findMerchantBySlug(slug)) ? "taken" : null;
  if (!reason) return { slug, available: true, reason: null, suggestion: null };
  return { slug, available: false, reason, suggestion: await availableSlug(slug) };
}

export type AccountInput = {
  merchantName: string;
  slug?: string;
  storeName?: string;
  address?: string;
  rewardLabel?: string; // vide : « Récompense offerte » dans la langue du patron
  goal: number;
  kind?: BusinessKind; // type de commerce : modèle de carte de départ
  acceptTerms: boolean; // conditions générales et accord de sous-traitance (case à cocher)
};

// Idempotent : un propriétaire qui a déjà son commerce le retrouve (status 'existing').
// `locale` : langue du tableau de bord à la création (emails, Stripe, textes par défaut du programme).
export async function createMerchantAccount(
  user: OwnerUser,
  input: AccountInput,
  locale: Locale = DEFAULT_LOCALE,
): Promise<{ merchantId: string; slug: string; status: "created" | "existing" }> {
  const existing = await findMerchantByOwnerUserId(user.id);
  if (existing) {
    const slug = await withMerchant(existing.merchantId, async (tx) => (await tx.select({ slug: merchants.slug }).from(merchants))[0]?.slug ?? "");
    return { merchantId: existing.merchantId, slug, status: "existing" };
  }
  if (!user.email) throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "email", message: validationKey("accountEmail") }] });
  if (!input.acceptTerms) throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "acceptTerms", message: validationKey("acceptTerms") }] });

  const requested = input.slug ? slugify(input.slug) : slugify(input.merchantName);
  if (input.slug && !SLUG_PATTERN.test(requested)) {
    throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "slug", message: validationKey("slug") }] });
  }
  if (input.slug && RESERVED_SLUGS.has(requested)) {
    throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "slug", message: validationKey("slugReserved") }] });
  }
  if (input.slug && (await findMerchantBySlug(requested))) {
    throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "slug", message: validationKey("slugTaken") }] });
  }
  const slug = input.slug ? requested : await availableSlug(requested);
  // L'identifiant est connu AVANT l'insertion : la politique RLS de merchants l'exige.
  const merchantId = randomUUID();
  const t = translator(locale, "dashboard");
  const design = kindDesign(input.kind);
  try {
    await withMerchant(merchantId, async (tx) => {
      await tx.insert(merchants).values({
        id: merchantId,
        name: input.merchantName,
        slug,
        ownerUserId: user.id,
        ownerEmail: user.email ?? "",
        locale,
        termsAcceptedAt: new Date(),
        termsVersion: TERMS_VERSION,
      });
      await tx.insert(stores).values({ merchantId, name: input.storeName ?? input.merchantName, address: input.address ?? null });
      const [program] = await tx
        .insert(programs)
        .values({
          merchantId,
          name: t("defaults.programName"),
          type: "stamps",
          goal: input.goal,
          rewardLabel: input.rewardLabel ?? t("defaults.rewardLabel"),
          welcomeStamps: 1,
          ...(design ? { design } : {}),
        })
        .returning({ id: programs.id });
      if (!program) throw new Error("programme non créé");
      await notifyProgramChanged(tx, program.id);
    });
  } catch (error) {
    if (isUniqueViolation(error, "merchants_slug_unique")) {
      throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "slug", message: validationKey("slugTaken") }] });
    }
    throw error;
  }
  return { merchantId, slug, status: "created" };
}

export async function getAccount(merchantId: string) {
  return withMerchant(merchantId, async (tx) => {
    const [merchant] = await tx
      .select({
        id: merchants.id,
        name: merchants.name,
        slug: merchants.slug,
        ownerEmail: merchants.ownerEmail,
        logoUrl: merchants.logoUrl,
        locale: merchants.locale,
      })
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
    // Essai gratuit posé à l'inscription : affiché tant qu'aucune offre n'est choisie.
    const access = await merchantAccessWithinTx(tx);
    return {
      merchant,
      subscription: subscription ?? null,
      trial: subscription ? null : { endsAt: access.trialEndsAt, expired: access.trialExpired },
      suspended: access.suspended, // bloqué par l'administrateur : lecture seule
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

// Langue du commerce = langue choisie par le patron dans son tableau de bord (emails, Stripe).
export async function updateMerchantLocale(merchantId: string, locale: Locale): Promise<{ locale: Locale }> {
  await withMerchant(merchantId, (tx) => tx.update(merchants).set({ locale }));
  return { locale };
}
