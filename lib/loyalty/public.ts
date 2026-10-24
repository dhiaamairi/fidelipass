// Lectures publiques : page d'inscription d'un commerce, carte web du client (cookie obligatoire).
import { and, asc, eq, isNull, notInArray, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { CustomerSession } from "@/lib/auth/customer";
import { designAssetUrls } from "@/lib/card-design/banner";
import { parseCardDesign } from "@/lib/card-design/schema";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import { findMerchantBySlug } from "@/lib/db/admin";
import { REVIEW_MIN_VISITS } from "@/lib/dashboard/reviews";
import { cards, customers, devices, merchants, programs, transactions } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { appleWalletConfigured } from "@/lib/wallet/apple";
import { googleWalletPublished } from "@/lib/wallet/google-http";
import { webPushPublicKey } from "@/lib/notify/web-push";
import { customerEmailConfigured } from "@/lib/notify/card-email";
import { maskEmail } from "./card-app";
import { translator } from "@/lib/i18n/catalog";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { describeBonusRule, parseBonusRules } from "./bonus";
import { progress, rewardAvailable } from "./engine";
import { cardOffersWithinTx } from "./offers";

export async function getPublicMerchant(slug: string, locale: Locale = DEFAULT_LOCALE) {
  const found = await findMerchantBySlug(slug);
  if (!found) throw new ApiError(404, "MERCHANT_NOT_FOUND");
  return withMerchant(found.merchantId, async (tx) => {
    const [row] = await tx
      .select({
        name: merchants.name,
        slug: merchants.slug,
        logoUrl: merchants.logoUrl,
        programName: programs.name,
        type: programs.type,
        goal: programs.goal,
        rewardLabel: programs.rewardLabel,
        welcomeStamps: programs.welcomeStamps,
        referralEnabled: programs.referralEnabled,
        referralBonus: programs.referralBonus,
        design: programs.design,
        bonusRules: programs.bonusRules,
      })
      .from(merchants)
      .innerJoin(programs, and(eq(programs.merchantId, merchants.id), eq(programs.active, true)))
      .orderBy(asc(programs.createdAt))
      .limit(1);
    if (!row) throw new ApiError(404, "MERCHANT_NOT_FOUND");
    const { programName, type, goal, rewardLabel, welcomeStamps, referralEnabled, referralBonus, bonusRules, ...merchant } = row;
    const referralOn = referralEnabled && planHas(await merchantPlanWithinTx(tx), "referral"); // parrainage : offre Pro
    const design = parseCardDesign(row.design);
    const urls = designAssetUrls(design, row.slug);
    return {
      name: merchant.name,
      slug: merchant.slug,
      logoUrl: urls.logoUrl ?? merchant.logoUrl,
      program: {
        name: programName,
        type,
        goal,
        rewardLabel,
        welcomeStamps,
        referralBonus: referralOn ? referralBonus : 0, // offert au parrain et au filleul au premier passage (0 = pas de parrainage)
        design,
        bannerUrl: urls.bannerUrl,
        backdropUrl: urls.backdropUrl,
        bonuses: parseBonusRules(bonusRules).map((rule) => describeBonusRule(rule, type, translator(locale, "common"))),
      },
    };
  });
}

// Seule la carte du client du cookie est visible ; toute autre carte est « introuvable ».
export async function getCustomerCard(session: CustomerSession, cardId: string, locale: Locale = DEFAULT_LOCALE) {
  return withMerchant(session.merchantId, async (tx) => {
    const [row] = await tx
      .select({
        cardId: cards.id,
        qrToken: cards.qrToken,
        balance: cards.balance,
        goal: cards.goal,
        lastMessage: cards.lastMessage,
        firstName: customers.firstName,
        email: customers.email,
        emailOptOutAt: customers.emailOptOutAt,
        consentMarketingAt: customers.consentMarketingAt,
        googleReviewUrl: merchants.googleReviewUrl,
        merchantName: merchants.name,
        merchantSlug: merchants.slug,
        logoUrl: merchants.logoUrl,
        programName: programs.name,
        type: programs.type,
        rewardLabel: programs.rewardLabel,
        design: programs.design,
        bonusRules: programs.bonusRules,
        referralEnabled: programs.referralEnabled,
        referralBonus: programs.referralBonus,
        referralCode: cards.referralCode,
      })
      .from(cards)
      .innerJoin(customers, eq(customers.id, cards.customerId))
      .innerJoin(programs, eq(programs.id, cards.programId))
      .innerJoin(merchants, eq(merchants.id, cards.merchantId))
      .where(and(eq(cards.id, cardId), eq(cards.customerId, session.customerId), eq(cards.status, "active")));
    if (!row) throw new ApiError(404, "CARD_NOT_FOUND");
    const design = parseCardDesign(row.design);
    const urls = designAssetUrls(design, row.merchantSlug);
    // Présentoir NFC actif (offre Pro) : la carte web propose d'y valider son passage.
    const [stand] = await tx
      .select({ id: devices.id })
      .from(devices)
      .where(and(eq(devices.kind, "nfc_stand"), isNull(devices.revokedAt)))
      .limit(1);
    const plan = await merchantPlanWithinTx(tx);
    const nfcStand = stand !== undefined && planHas(plan, "counter_qr");
    // Avis Google (Pro) : proposé aux clients revenus au moins REVIEW_MIN_VISITS fois.
    let review: { url: string } | null = null;
    if (row.googleReviewUrl && planHas(plan, "reviews")) {
      const [visits] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(transactions)
        .where(and(eq(transactions.cardId, row.cardId), eq(transactions.type, "earn"), isNull(transactions.voidedAt), notInArray(transactions.method, ["enroll", "referral"])));
      if ((visits?.count ?? 0) >= REVIEW_MIN_VISITS) review = { url: row.googleReviewUrl };
    }
    const offers = await cardOffersWithinTx(tx, row.cardId);
    const pushKey = webPushPublicKey();
    return {
      cardId: row.cardId,
      firstName: row.firstName,
      merchant: { name: row.merchantName, logoUrl: urls.logoUrl ?? row.logoUrl },
      program: {
        name: row.programName,
        type: row.type,
        rewardLabel: row.rewardLabel,
        design,
        bannerUrl: urls.bannerUrl,
        backdropUrl: urls.backdropUrl,
        bonuses: parseBonusRules(row.bonusRules).map((rule) => describeBonusRule(rule, row.type, translator(locale, "common"))),
      },
      balance: row.balance,
      goal: row.goal,
      remaining: progress(row).remaining,
      rewardAvailable: rewardAvailable(row),
      qrCode: `fp:${row.qrToken}`,
      lastMessage: row.lastMessage,
      // Boutons d'ajout proposés seulement si le Wallet est configuré (Google : et publié, hors mode démo).
      wallets: { apple: appleWalletConfigured(), google: googleWalletPublished() },
      // Notifications web (carte sans Wallet) : clé publique pour s'abonner, null si non branchées.
      push: pushKey === null ? null : { publicKey: pushKey },
      // E-mail du client, masqué ; `optedOut` : désinscrit des messages par e-mail.
      email: row.email === null ? null : { address: maskEmail(row.email), optedOut: row.emailOptOutAt !== null },
      emailEnabled: customerEmailConfigured(), // e-mails aux clients branchés sur ce serveur
      marketing: row.consentMarketingAt !== null, // accord aux offres, retirable depuis la carte
      review, // lien d'avis Google (Pro), après quelques visites
      offers: offers.map((offer) => ({ ...offer, endsAt: offer.endsAt.toISOString() })), // offres limitées en cours
      // Lien de parrainage /{slug}?ref={code} ; null si le commerce ne propose pas de parrainage.
      referral:
        row.referralEnabled && planHas(plan, "referral") && row.referralBonus > 0 && row.referralCode
          ? { bonus: row.referralBonus, slug: row.merchantSlug, code: row.referralCode }
          : null,
      nfcStand,
    };
  });
}
