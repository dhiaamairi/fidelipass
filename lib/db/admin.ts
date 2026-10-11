// ⚠️ ACCÈS HORS RLS — connexion DATABASE_URL_ADMIN (rôle BYPASSRLS).
// Ce fichier contient UNIQUEMENT les fonctions listées dans docs/SPEC_BACKEND.md §2
// (« Accès hors RLS »). Interdit d'y ajouter de la logique métier ou une fonction absente de
// cette liste sans accord explicite. Les recherches ne renvoient que des identifiants
// (et l'état strictement nécessaire) ; tout le reste se fait ensuite dans withMerchant.
import { and, asc, eq, gt, isNotNull } from "drizzle-orm";
import { createConnection, requireEnv, type Db } from "./client";
import { cards, devices, merchants, pairingCodes, walletRegistrations } from "./schema";

const cache = globalThis as unknown as { fidelipassAdminConnection?: ReturnType<typeof createConnection> };

function adminDb(): Db {
  cache.fidelipassAdminConnection ??= createConnection(requireEnv("DATABASE_URL_ADMIN"));
  return cache.fidelipassAdminConnection.db;
}

export async function closeAdminDb(): Promise<void> {
  await cache.fidelipassAdminConnection?.sql.end();
  cache.fidelipassAdminConnection = undefined;
}

export async function findMerchantBySlug(slug: string): Promise<{ merchantId: string } | null> {
  const [row] = await adminDb()
    .select({ merchantId: merchants.id })
    .from(merchants)
    .where(eq(merchants.slug, slug))
    .limit(1);
  return row ?? null;
}

// MVP : un propriétaire = un commerce. S'il en existait plusieurs, on prend le plus ancien.
export async function findMerchantByOwnerUserId(userId: string): Promise<{ merchantId: string } | null> {
  const [row] = await adminDb()
    .select({ merchantId: merchants.id })
    .from(merchants)
    .where(eq(merchants.ownerUserId, userId))
    .orderBy(asc(merchants.createdAt))
    .limit(1);
  return row ?? null;
}

export async function findMerchantByStripeCustomerId(customerId: string): Promise<{ merchantId: string } | null> {
  const [row] = await adminDb()
    .select({ merchantId: merchants.id })
    .from(merchants)
    .where(eq(merchants.stripeCustomerId, customerId))
    .limit(1);
  return row ?? null;
}

export async function findDeviceByTokenHash(tokenHash: string): Promise<{
  deviceId: string;
  merchantId: string;
  storeId: string;
  revokedAt: Date | null;
} | null> {
  const [row] = await adminDb()
    .select({
      deviceId: devices.id,
      merchantId: devices.merchantId,
      storeId: devices.storeId,
      revokedAt: devices.revokedAt,
    })
    .from(devices)
    .where(eq(devices.tokenHash, tokenHash))
    .limit(1);
  return row ?? null;
}

// Ne vérifie ni l'expiration ni l'usage : c'est l'UPDATE atomique dans withMerchant qui décide (SPEC §6.1).
export async function findPairingCodeByHash(codeHash: string): Promise<{ merchantId: string } | null> {
  const [row] = await adminDb()
    .select({ merchantId: pairingCodes.merchantId })
    .from(pairingCodes)
    .where(eq(pairingCodes.codeHash, codeHash))
    .limit(1);
  return row ?? null;
}

export async function findCardByAppleSerial(serial: string): Promise<{ cardId: string; merchantId: string } | null> {
  const [row] = await adminDb()
    .select({ cardId: cards.id, merchantId: cards.merchantId })
    .from(cards)
    .where(eq(cards.appleSerial, serial))
    .limit(1);
  return row ?? null;
}

// Web service Apple : cartes d'un iPhone modifiées depuis `since` (tous commerces confondus,
// Apple n'envoie pas de jeton sur cette route). La route vérifie elle-même le passTypeId.
export async function listUpdatedSerialsForDevice(
  deviceLibraryId: string,
  since: Date | null,
): Promise<{ serialNumbers: string[]; lastUpdated: Date | null }> {
  const conditions = [eq(walletRegistrations.deviceLibraryId, deviceLibraryId), isNotNull(cards.appleSerial)];
  if (since) conditions.push(gt(cards.updatedAt, since));
  const rows = await adminDb()
    .select({ serial: cards.appleSerial, updatedAt: cards.updatedAt })
    .from(walletRegistrations)
    .innerJoin(cards, eq(cards.id, walletRegistrations.cardId))
    .where(and(...conditions));
  const serialNumbers = rows.flatMap((r) => (r.serial ? [r.serial] : []));
  const lastUpdated = rows.reduce<Date | null>((max, r) => (max && max >= r.updatedAt ? max : r.updatedAt), null);
  return { serialNumbers, lastUpdated };
}

export async function listMerchantIds(): Promise<string[]> {
  const rows = await adminDb().select({ id: merchants.id }).from(merchants).orderBy(asc(merchants.createdAt));
  return rows.map((r) => r.id);
}
