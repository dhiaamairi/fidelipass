// Un commerce du comptoir avec un programme, un client et sa carte.
import { randomBytes, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import type { TransactionActor } from "@/lib/loyalty/transactions";
import { createCounterFixture, type CounterFixture } from "./counter";
import { superDb } from "./db";

export type LoyaltyOptions = {
  type?: "stamps" | "points";
  goal?: number;
  cooldownMinutes?: number;
  maxPerDay?: number;
  pointsPerUnit?: string;
  balance?: number;
  timezone?: string;
  welcomeStamps?: number;
};

type StaffKey = keyof CounterFixture["staff"];
const ROLES: Record<StaffKey, "owner" | "staff"> = {
  owner: "owner",
  employee: "staff",
  otherStore: "staff",
  inactive: "staff",
};

export type LoyaltyFixture = CounterFixture & {
  programId: string;
  customerId: string;
  cardId: string;
  cardToken: string;
  appleSerial: string;
  appleAuthToken: string;
  phone: string;
  actor: (who?: StaffKey, idempotencyKey?: string) => TransactionActor;
};

export async function createLoyaltyFixture(options: LoyaltyOptions = {}): Promise<LoyaltyFixture> {
  const base = await createCounterFixture();
  if (options.timezone) {
    await superDb.update(schema.merchants).set({ timezone: options.timezone }).where(eq(schema.merchants.id, base.merchantId));
  }
  const goal = options.goal ?? 10;
  const [program] = await superDb
    .insert(schema.programs)
    .values({
      merchantId: base.merchantId,
      name: "Carte de fidélité",
      type: options.type ?? "stamps",
      goal,
      pointsPerUnit: options.pointsPerUnit ?? "1",
      cooldownMinutes: options.cooldownMinutes ?? 120,
      maxPerDay: options.maxPerDay ?? 3,
      welcomeStamps: options.welcomeStamps ?? 0,
      rewardLabel: "Coupe offerte",
    })
    .returning({ id: schema.programs.id });
  const phone = "+33612345678";
  const [customer] = await superDb
    .insert(schema.customers)
    .values({ merchantId: base.merchantId, firstName: "Karim", phoneE164: phone })
    .returning({ id: schema.customers.id });
  if (!program || !customer) throw new Error("fixture incomplète");

  const cardToken = randomBytes(16).toString("base64url");
  const appleSerial = randomUUID();
  const appleAuthToken = randomBytes(24).toString("base64url");
  const balance = options.balance ?? 0;
  const [card] = await superDb
    .insert(schema.cards)
    .values({
      merchantId: base.merchantId,
      programId: program.id,
      customerId: customer.id,
      qrToken: cardToken,
      goal,
      balance,
      appleSerial,
      appleAuthToken,
    })
    .returning({ id: schema.cards.id });
  if (!card) throw new Error("fixture incomplète");
  // Le solde de départ est justifié par le journal, pour que le contrôle des soldes reste juste.
  if (balance !== 0) {
    await superDb.insert(schema.transactions).values({
      merchantId: base.merchantId,
      cardId: card.id,
      type: "adjust",
      delta: balance,
      method: "dashboard",
      idempotencyKey: randomUUID(),
      reason: "solde de départ du test",
    });
  }

  return {
    ...base,
    programId: program.id,
    customerId: customer.id,
    cardId: card.id,
    cardToken,
    appleSerial,
    appleAuthToken,
    phone,
    actor: (who = "employee", idempotencyKey = randomUUID()) => ({
      merchantId: base.merchantId,
      storeId: base.storeId,
      deviceId: base.deviceId,
      staff: { id: base.staff[who].id, role: ROLES[who] },
      idempotencyKey,
    }),
  };
}
