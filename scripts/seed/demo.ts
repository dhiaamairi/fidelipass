// Données de démonstration locales. Passe par withMerchant (rôle applicatif, RLS active),
// comme la création d'un vrai compte commerçant (SPEC §6.4).
import { randomUUID } from "node:crypto";
import { asc, sql } from "drizzle-orm";
import { hashPin, sha256Hex } from "@/lib/auth/hashing";
import { findMerchantBySlug } from "@/lib/db/admin";
import { merchants, pairingCodes, programs, staff, stores } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { notifyProgramChanged } from "@/lib/loyalty/programs";

export const DEMO = {
  slug: "barbier-demo",
  ownerEmail: "demo@fidelipass.test",
  pairingCode: "DEMO2026",
  pins: { owner: "1234", staff: "5678" },
} as const;

export type SeedResult = { merchantId: string; created: boolean; pairingCodeExpiresAt: Date };

export async function seedDemo(): Promise<SeedResult> {
  const existing = await findMerchantBySlug(DEMO.slug);
  const merchantId = existing?.merchantId ?? randomUUID();

  return withMerchant(merchantId, async (tx) => {
    if (!existing) {
      await tx.insert(merchants).values({
        id: merchantId,
        name: "Barbier Démo",
        slug: DEMO.slug,
        ownerUserId: randomUUID(), // pas de compte Supabase en local
        ownerEmail: DEMO.ownerEmail,
      });
      const [store] = await tx
        .insert(stores)
        .values({ merchantId, name: "Barbier Démo — Centre", address: "1 rue de la Démo, 75001 Paris" })
        .returning({ id: stores.id });
      if (!store) throw new Error("seed : boutique non créée");
      const [program] = await tx
        .insert(programs)
        .values({
          merchantId,
          name: "Carte de fidélité",
          type: "stamps",
          goal: 10,
          welcomeStamps: 1,
          cooldownMinutes: 120,
          maxPerDay: 3,
          rewardLabel: "Coupe offerte",
        })
        .returning({ id: programs.id });
      if (!program) throw new Error("seed : programme non créé");
      await notifyProgramChanged(tx, program.id); // classe Google Wallet créée par l'outbox
      await tx.insert(staff).values([
        { merchantId, name: "Patron Démo", role: "owner", pinHash: await hashPin(DEMO.pins.owner) },
        { merchantId, name: "Employé Démo", role: "staff", pinHash: await hashPin(DEMO.pins.staff) },
      ]);
    }

    const [store] = await tx.select({ id: stores.id }).from(stores).orderBy(asc(stores.createdAt)).limit(1);
    if (!store) throw new Error("seed : aucune boutique pour le commerce de démonstration");

    // Code d'appairage connu, renouvelé à chaque exécution, valable 10 minutes comme un vrai code.
    const [code] = await tx
      .insert(pairingCodes)
      .values({
        codeHash: sha256Hex(DEMO.pairingCode),
        merchantId,
        storeId: store.id,
        expiresAt: sql`now() + interval '10 minutes'`,
      })
      .onConflictDoUpdate({
        target: pairingCodes.codeHash,
        set: { storeId: store.id, expiresAt: sql`now() + interval '10 minutes'`, usedAt: null },
      })
      .returning({ expiresAt: pairingCodes.expiresAt });
    if (!code) throw new Error("seed : code d'appairage non créé");

    return { merchantId, created: !existing, pairingCodeExpiresAt: code.expiresAt };
  });
}
