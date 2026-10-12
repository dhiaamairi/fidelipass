// Lectures publiques : page d'inscription d'un commerce, carte web du client (cookie obligatoire).
import { and, asc, eq } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { CustomerSession } from "@/lib/auth/customer";
import { findMerchantBySlug } from "@/lib/db/admin";
import { cards, customers, merchants, programs } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { appleWalletConfigured } from "@/lib/wallet/apple";
import { googleWalletConfigured } from "@/lib/wallet/google-http";
import { progress, rewardAvailable } from "./engine";

export async function getPublicMerchant(slug: string) {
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
        design: programs.design,
      })
      .from(merchants)
      .innerJoin(programs, and(eq(programs.merchantId, merchants.id), eq(programs.active, true)))
      .orderBy(asc(programs.createdAt))
      .limit(1);
    if (!row) throw new ApiError(404, "MERCHANT_NOT_FOUND");
    const { programName, type, goal, rewardLabel, welcomeStamps, design, ...merchant } = row;
    return { ...merchant, program: { name: programName, type, goal, rewardLabel, welcomeStamps, design } };
  });
}

// Seule la carte du client du cookie est visible ; toute autre carte est « introuvable ».
export async function getCustomerCard(session: CustomerSession, cardId: string) {
  return withMerchant(session.merchantId, async (tx) => {
    const [row] = await tx
      .select({
        cardId: cards.id,
        qrToken: cards.qrToken,
        balance: cards.balance,
        goal: cards.goal,
        lastMessage: cards.lastMessage,
        firstName: customers.firstName,
        merchantName: merchants.name,
        logoUrl: merchants.logoUrl,
        programName: programs.name,
        type: programs.type,
        rewardLabel: programs.rewardLabel,
        design: programs.design,
      })
      .from(cards)
      .innerJoin(customers, eq(customers.id, cards.customerId))
      .innerJoin(programs, eq(programs.id, cards.programId))
      .innerJoin(merchants, eq(merchants.id, cards.merchantId))
      .where(and(eq(cards.id, cardId), eq(cards.customerId, session.customerId), eq(cards.status, "active")));
    if (!row) throw new ApiError(404, "CARD_NOT_FOUND");
    return {
      cardId: row.cardId,
      firstName: row.firstName,
      merchant: { name: row.merchantName, logoUrl: row.logoUrl },
      program: { name: row.programName, type: row.type, rewardLabel: row.rewardLabel, design: row.design },
      balance: row.balance,
      goal: row.goal,
      remaining: progress(row).remaining,
      rewardAvailable: rewardAvailable(row),
      qrCode: `fp:${row.qrToken}`,
      lastMessage: row.lastMessage,
      // Boutons d'ajout proposés seulement si le Wallet correspondant est configuré.
      wallets: { apple: appleWalletConfigured(), google: googleWalletConfigured() },
    };
  });
}
