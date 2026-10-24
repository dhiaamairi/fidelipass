// Outils des tests qui touchent la base. La connexion superSql (superutilisateur, hors RLS)
// sert UNIQUEMENT à préparer et nettoyer les données ; le code testé passe par lib/db.
import { randomBytes, randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeEach } from "vitest";
import { closeAdminDb } from "@/lib/db/admin";
import { closeAppDb, requireEnv } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";

export const superSql = postgres(requireEnv("DATABASE_URL_ADMIN"), { max: 2, onnotice: () => {} });
export const superDb = drizzle(superSql, { schema });

export async function resetDatabase(): Promise<void> {
  const tables = await superSql<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  await superSql.unsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
}

// À appeler en tête de chaque fichier de test qui utilise la base.
export function setupTestDatabase(): void {
  beforeEach(resetDatabase);
  afterAll(async () => {
    await closeAppDb();
    await closeAdminDb();
    await superSql.end();
  });
}

export type MerchantFixture = {
  merchantId: string;
  slug: string;
  ownerUserId: string;
  stripeCustomerId: string;
  deviceTokenHash: string;
  appleSerial: string;
  storeId: string;
  programId: string;
  staffId: string;
  deviceId: string;
  customerId: string;
  cardId: string;
  transactionId: string;
  giftCardId: string;
  giftOperationId: string;
};

// Un commerce complet (boutique, programme, employé, appareil, client, carte, transaction,
// événement outbox, audit, abonnement, image, abonnement aux notifications web, carte cadeau et sa
// vente), inséré hors RLS pour préparer un test.
export async function createMerchantFixture(label: string): Promise<MerchantFixture> {
  const merchantId = randomUUID();
  const suffix = randomBytes(4).toString("hex");
  const slug = `commerce-${label}-${suffix}`;
  const ownerUserId = randomUUID();
  const stripeCustomerId = `cus_${label}_${suffix}`;
  const deviceTokenHash = `token-${suffix}`;
  const appleSerial = `serial-${suffix}`;
  await superDb.insert(schema.merchants).values({
    id: merchantId,
    name: `Commerce ${label}`,
    slug,
    ownerUserId,
    ownerEmail: `${label}-${suffix}@fidelipass.test`,
    stripeCustomerId,
  });
  const [store] = await superDb
    .insert(schema.stores)
    .values({ merchantId, name: `Boutique ${label}` })
    .returning({ id: schema.stores.id });
  const [program] = await superDb
    .insert(schema.programs)
    .values({ merchantId, name: "Programme", goal: 10, rewardLabel: "Récompense" })
    .returning({ id: schema.programs.id });
  const [member] = await superDb
    .insert(schema.staff)
    .values({ merchantId, name: "Employé", pinHash: "non-utilisé-ici" })
    .returning({ id: schema.staff.id });
  if (!store || !program || !member) throw new Error("fixture incomplète");
  const [device] = await superDb
    .insert(schema.devices)
    .values({ merchantId, storeId: store.id, kind: "counter", tokenHash: deviceTokenHash })
    .returning({ id: schema.devices.id });
  const [customer] = await superDb
    .insert(schema.customers)
    .values({ merchantId, firstName: "Client", phoneE164: "+33600000000" })
    .returning({ id: schema.customers.id });
  if (!device || !customer) throw new Error("fixture incomplète");
  const [card] = await superDb
    .insert(schema.cards)
    .values({
      merchantId,
      programId: program.id,
      customerId: customer.id,
      qrToken: randomBytes(16).toString("base64url"),
      goal: 10,
      balance: 1,
      appleSerial,
      appleAuthToken: randomBytes(16).toString("hex"),
    })
    .returning({ id: schema.cards.id });
  if (!card) throw new Error("fixture incomplète");
  const [transaction] = await superDb
    .insert(schema.transactions)
    .values({
      merchantId,
      storeId: store.id,
      cardId: card.id,
      type: "earn",
      delta: 1,
      method: "scan",
      staffId: member.id,
      deviceId: device.id,
      idempotencyKey: randomUUID(),
    })
    .returning({ id: schema.transactions.id });
  if (!transaction) throw new Error("fixture incomplète");
  await superDb.insert(schema.outboxEvents).values({ merchantId, kind: "wallet.update", payload: { cardId: card.id } });
  await superDb.insert(schema.auditLogs).values({ merchantId, actor: `staff:${member.id}`, action: "test" });
  await superDb.insert(schema.subscriptions).values({ merchantId, plan: "essential", status: "trialing" });
  await superDb.insert(schema.media).values({
    merchantId,
    kind: "logo",
    contentType: "image/png",
    width: 1,
    height: 1,
    bytes: Buffer.from(`logo-${label}`),
    sha256: "0".repeat(64),
  });
  await superDb.insert(schema.pushSubscriptions).values({
    merchantId,
    cardId: card.id,
    endpoint: `https://fcm.googleapis.com/fcm/send/${label}-${suffix}`,
    p256dh: "cle-publique",
    auth: "secret",
  });
  const [giftCard] = await superDb
    .insert(schema.giftCards)
    .values({ merchantId, storeId: store.id, code: "ABCDEFGHJK", initialCents: 2000, balanceCents: 2000, expiresAt: new Date(Date.now() + 86_400_000) })
    .returning({ id: schema.giftCards.id });
  if (!giftCard) throw new Error("fixture incomplète");
  const [giftOperation] = await superDb
    .insert(schema.giftCardOperations)
    .values({ merchantId, giftCardId: giftCard.id, kind: "sell", deltaCents: 2000, staffId: member.id, storeId: store.id, idempotencyKey: randomUUID() })
    .returning({ id: schema.giftCardOperations.id });
  if (!giftOperation) throw new Error("fixture incomplète");
  return {
    merchantId,
    slug,
    ownerUserId,
    stripeCustomerId,
    deviceTokenHash,
    appleSerial,
    storeId: store.id,
    programId: program.id,
    staffId: member.id,
    deviceId: device.id,
    customerId: customer.id,
    cardId: card.id,
    transactionId: transaction.id,
    giftCardId: giftCard.id,
    giftOperationId: giftOperation.id,
  };
}
