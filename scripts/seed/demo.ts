// Données de démonstration locales. Passe par withMerchant (rôle applicatif, RLS active),
// comme la création d'un vrai compte commerçant (SPEC §6.4).
import { randomUUID } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import { hashPin, sha256Hex } from "@/lib/auth/hashing";
import { findMerchantBySlug } from "@/lib/db/admin";
import { merchants, pairingCodes, programs, staff, stores } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { notifyProgramChanged } from "@/lib/loyalty/programs";

import { DEMO, demoSettings, type DemoSettings } from "./demo-account";

export { DEMO };

export type SeedResult = { merchantId: string; created: boolean; pairingCodeExpiresAt: Date };

export async function seedDemo(settings: DemoSettings = demoSettings()): Promise<SeedResult> {
  const existing = await findMerchantBySlug(DEMO.slug);
  const merchantId = existing?.merchantId ?? randomUUID();

  return withMerchant(merchantId, async (tx) => {
    if (!existing) {
      await tx.insert(merchants).values({
        id: merchantId,
        name: "Barbier Démo",
        slug: DEMO.slug,
        ownerUserId: settings.ownerUserId, // par défaut : compte du serveur de connexion local (npm run dev:auth)
        ownerEmail: settings.ownerEmail,
        // Démonstration : jamais en fin d'essai (un vrai commerce a TRIAL_DAYS).
        trialEndsAt: sql`now() + interval '10 years'`,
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
    } else {
      // Démo hébergée : le patron de démo suit le compte indiqué, même après la création du commerce.
      await tx.update(merchants).set({ ownerUserId: settings.ownerUserId, ownerEmail: settings.ownerEmail }).where(eq(merchants.id, merchantId));
    }

    const [store] = await tx.select({ id: stores.id }).from(stores).orderBy(asc(stores.createdAt)).limit(1);
    if (!store) throw new Error("seed : aucune boutique pour le commerce de démonstration");

    // Code d'appairage connu, renouvelé à chaque exécution, valable 10 minutes comme un vrai code
    // (davantage sur une démo hébergée, DEMO_PAIRING_MINUTES).
    const expiresAt = sql`now() + make_interval(mins => ${settings.pairingMinutes}::int)`;
    const [code] = await tx
      .insert(pairingCodes)
      .values({
        codeHash: sha256Hex(DEMO.pairingCode),
        merchantId,
        storeId: store.id,
        expiresAt,
      })
      .onConflictDoUpdate({
        target: pairingCodes.codeHash,
        set: { storeId: store.id, expiresAt, usedAt: null },
      })
      .returning({ expiresAt: pairingCodes.expiresAt });
    if (!code) throw new Error("seed : code d'appairage non créé");

    return { merchantId, created: !existing, pairingCodeExpiresAt: code.expiresAt };
  });
}
