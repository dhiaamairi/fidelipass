// lib/db/admin.ts : recherches hors RLS, qui ne renvoient que des identifiants.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import {
  findCardByAppleSerial,
  findDeviceByTokenHash,
  findMerchantByOwnerUserId,
  findMerchantBySlug,
  findMerchantByStripeCustomerId,
  findPairingCodeByHash,
  listMerchantIds,
  listUpdatedSerialsForDevice,
} from "@/lib/db/admin";
import { cards, pairingCodes, walletRegistrations } from "@/lib/db/schema";
import { createMerchantFixture, superDb, setupTestDatabase, type MerchantFixture } from "../helpers/db";

setupTestDatabase();

let a: MerchantFixture;
let b: MerchantFixture;

beforeEach(async () => {
  a = await createMerchantFixture("a");
  b = await createMerchantFixture("b");
});

describe("recherches de commerce", () => {
  it("findMerchantBySlug", async () => {
    expect(await findMerchantBySlug(a.slug)).toEqual({ merchantId: a.merchantId });
    expect(await findMerchantBySlug("inconnu")).toBeNull();
  });

  it("findMerchantByOwnerUserId", async () => {
    expect(await findMerchantByOwnerUserId(b.ownerUserId)).toEqual({ merchantId: b.merchantId });
    expect(await findMerchantByOwnerUserId(randomUUID())).toBeNull();
  });

  it("findMerchantByStripeCustomerId", async () => {
    expect(await findMerchantByStripeCustomerId(a.stripeCustomerId)).toEqual({ merchantId: a.merchantId });
    expect(await findMerchantByStripeCustomerId("cus_inconnu")).toBeNull();
  });

  it("listMerchantIds", async () => {
    expect(await listMerchantIds()).toEqual([a.merchantId, b.merchantId]);
  });
});

describe("recherches d'appareil, de code et de carte", () => {
  it("findDeviceByTokenHash renvoie l'appareil, son commerce, sa boutique et sa révocation", async () => {
    expect(await findDeviceByTokenHash(a.deviceTokenHash)).toEqual({
      deviceId: a.deviceId,
      merchantId: a.merchantId,
      storeId: a.storeId,
      revokedAt: null,
    });
    expect(await findDeviceByTokenHash("inconnu")).toBeNull();
  });

  it("findPairingCodeByHash", async () => {
    await superDb.insert(pairingCodes).values({
      codeHash: "hash-du-code",
      merchantId: b.merchantId,
      storeId: b.storeId,
      expiresAt: new Date(Date.now() + 600_000),
    });
    expect(await findPairingCodeByHash("hash-du-code")).toEqual({ merchantId: b.merchantId });
    expect(await findPairingCodeByHash("inconnu")).toBeNull();
  });

  it("findCardByAppleSerial", async () => {
    expect(await findCardByAppleSerial(a.appleSerial)).toEqual({ cardId: a.cardId, merchantId: a.merchantId });
    expect(await findCardByAppleSerial("inconnu")).toBeNull();
  });
});

describe("listUpdatedSerialsForDevice", () => {
  beforeEach(async () => {
    // Un même iPhone porte une carte de A et une carte de B.
    await superDb.update(cards).set({ updatedAt: new Date("2026-01-01T00:00:00Z") }).where(eq(cards.id, a.cardId));
    await superDb.update(cards).set({ updatedAt: new Date("2026-06-01T00:00:00Z") }).where(eq(cards.id, b.cardId));
    await superDb.insert(walletRegistrations).values([
      { deviceLibraryId: "iphone-1", cardId: a.cardId, merchantId: a.merchantId, pushToken: "t1" },
      { deviceLibraryId: "iphone-1", cardId: b.cardId, merchantId: b.merchantId, pushToken: "t1" },
    ]);
  });

  it("sans date, renvoie toutes les cartes de l'iPhone, tous commerces confondus", async () => {
    const result = await listUpdatedSerialsForDevice("iphone-1", null);
    expect(result.serialNumbers.sort()).toEqual([a.appleSerial, b.appleSerial].sort());
    expect(result.lastUpdated).toEqual(new Date("2026-06-01T00:00:00Z"));
  });

  it("avec une date, ne renvoie que les cartes modifiées depuis", async () => {
    const result = await listUpdatedSerialsForDevice("iphone-1", new Date("2026-03-01T00:00:00Z"));
    expect(result).toEqual({ serialNumbers: [b.appleSerial], lastUpdated: new Date("2026-06-01T00:00:00Z") });
  });

  it("iPhone inconnu ou rien de modifié : liste vide", async () => {
    expect(await listUpdatedSerialsForDevice("iphone-inconnu", null)).toEqual({ serialNumbers: [], lastUpdated: null });
    expect(await listUpdatedSerialsForDevice("iphone-1", new Date("2026-07-01T00:00:00Z"))).toEqual({
      serialNumbers: [],
      lastUpdated: null,
    });
  });
});
