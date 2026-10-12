// Web service imposé par Apple (SPEC §6.3) et téléchargement de la carte par le client.
import { timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import type { CustomerSession } from "@/lib/auth/customer";
import { findCardByAppleSerial, listUpdatedSerialsForDevice } from "@/lib/db/admin";
import { cards, walletRegistrations } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { appleWalletConfigured, buildApplePass, loadApplePassData } from "./apple";

export type ApplePassAuth = { cardId: string; merchantId: string };

function samePassType(passTypeId: string): boolean {
  return passTypeId === process.env.APPLE_PASS_TYPE_ID;
}

// « Authorization: ApplePass <apple_auth_token> » comparé en temps constant.
export async function authorizeApplePass(
  passTypeId: string,
  serial: string,
  authorization: string | null,
): Promise<ApplePassAuth | null> {
  const token = /^ApplePass\s+(\S+)$/.exec(authorization ?? "")?.[1];
  if (!token || !samePassType(passTypeId)) return null;
  const card = await findCardByAppleSerial(serial);
  if (!card) return null;
  const expected = await withMerchant(card.merchantId, async (tx) => {
    const [row] = await tx.select({ token: cards.appleAuthToken }).from(cards).where(eq(cards.id, card.cardId));
    return row?.token ?? null;
  });
  if (!expected || expected.length !== token.length) return null;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(token)) ? card : null;
}

// 201 si nouvel enregistrement, 200 s'il existait (le jeton de push est mis à jour).
export async function registerAppleDevice(
  auth: ApplePassAuth,
  deviceLibraryId: string,
  pushToken: string,
): Promise<"created" | "existing"> {
  return withMerchant(auth.merchantId, async (tx) => {
    const [row] = await tx
      .insert(walletRegistrations)
      .values({ deviceLibraryId, cardId: auth.cardId, merchantId: auth.merchantId, pushToken })
      .onConflictDoUpdate({ target: [walletRegistrations.deviceLibraryId, walletRegistrations.cardId], set: { pushToken } })
      .returning({ inserted: sql<boolean>`(xmax = 0)` });
    return row?.inserted ? "created" : "existing";
  });
}

export async function unregisterAppleDevice(auth: ApplePassAuth, deviceLibraryId: string): Promise<void> {
  await withMerchant(auth.merchantId, (tx) =>
    tx
      .delete(walletRegistrations)
      .where(and(eq(walletRegistrations.deviceLibraryId, deviceLibraryId), eq(walletRegistrations.cardId, auth.cardId))),
  );
}

// `passesUpdatedSince` est l'étiquette renvoyée au passage précédent (millisecondes depuis 1970).
export async function listUpdatedPasses(
  deviceLibraryId: string,
  passTypeId: string,
  passesUpdatedSince: string | null,
): Promise<{ serialNumbers: string[]; lastUpdated: string } | null> {
  if (!samePassType(passTypeId)) return null;
  const sinceMs = passesUpdatedSince && /^\d{1,15}$/.test(passesUpdatedSince) ? Number(passesUpdatedSince) : null;
  const { serialNumbers, lastUpdated } = await listUpdatedSerialsForDevice(
    deviceLibraryId,
    sinceMs === null ? null : new Date(sinceMs),
  );
  if (serialNumbers.length === 0 || !lastUpdated) return null;
  return { serialNumbers, lastUpdated: String(lastUpdated.getTime()) };
}

export async function latestApplePass(auth: ApplePassAuth): Promise<{ buffer: Buffer; updatedAt: Date }> {
  const loaded = await withMerchant(auth.merchantId, async (tx) => {
    const data = await loadApplePassData(tx, auth.cardId);
    const [row] = await tx.select({ updatedAt: cards.updatedAt }).from(cards).where(eq(cards.id, auth.cardId));
    return data && row ? { data, updatedAt: row.updatedAt } : null;
  });
  if (!loaded) throw new ApiError(404, "CARD_NOT_FOUND");
  return { buffer: await buildApplePass(loaded.data), updatedAt: loaded.updatedAt };
}

// Téléchargement par le client (cookie) : seulement sa propre carte active.
export async function customerApplePass(session: CustomerSession, cardId: string): Promise<Buffer> {
  if (!appleWalletConfigured()) throw new ApiError(503, "WALLET_UNAVAILABLE");
  const data = await withMerchant(session.merchantId, async (tx) => {
    const [owned] = await tx
      .select({ id: cards.id })
      .from(cards)
      .where(and(eq(cards.id, cardId), eq(cards.customerId, session.customerId), eq(cards.status, "active")));
    return owned ? loadApplePassData(tx, cardId) : null;
  });
  if (!data) throw new ApiError(404, "CARD_NOT_FOUND");
  return buildApplePass(data);
}
