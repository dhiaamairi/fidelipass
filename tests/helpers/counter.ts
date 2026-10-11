// Un commerce prêt pour le comptoir : 2 boutiques, 4 employés aux PIN connus, 1 appareil activé.
import { randomBytes, randomUUID } from "node:crypto";
import { generateDeviceToken, hashDeviceToken } from "@/lib/auth/device";
import { hashPin } from "@/lib/auth/hashing";
import * as schema from "@/lib/db/schema";
import { superDb } from "./db";

export type CounterFixture = {
  merchantId: string;
  slug: string;
  storeId: string;
  otherStoreId: string;
  deviceId: string;
  deviceToken: string;
  staff: Record<"owner" | "employee" | "otherStore" | "inactive", { id: string; pin: string }>;
};

export async function createCounterFixture(): Promise<CounterFixture> {
  const merchantId = randomUUID();
  const suffix = randomBytes(4).toString("hex");
  const slug = `comptoir-${suffix}`;
  await superDb.insert(schema.merchants).values({
    id: merchantId,
    name: "Comptoir Test",
    slug,
    ownerUserId: randomUUID(),
    ownerEmail: `comptoir-${suffix}@fidelipass.test`,
  });
  const [store, otherStore] = await superDb
    .insert(schema.stores)
    .values([
      { merchantId, name: "Boutique principale" },
      { merchantId, name: "Autre boutique" },
    ])
    .returning({ id: schema.stores.id });
  if (!store || !otherStore) throw new Error("fixture incomplète");

  const members = [
    { key: "owner", name: "Patron", role: "owner", storeId: null, pin: "1234", active: true },
    { key: "employee", name: "Employé", role: "staff", storeId: store.id, pin: "5678", active: true },
    { key: "otherStore", name: "Employé ailleurs", role: "staff", storeId: otherStore.id, pin: "4321", active: true },
    { key: "inactive", name: "Ancien employé", role: "staff", storeId: null, pin: "9999", active: false },
  ] as const;
  const staff = {} as CounterFixture["staff"];
  for (const m of members) {
    const [row] = await superDb
      .insert(schema.staff)
      .values({ merchantId, name: m.name, role: m.role, storeId: m.storeId, active: m.active, pinHash: await hashPin(m.pin) })
      .returning({ id: schema.staff.id });
    if (!row) throw new Error("fixture incomplète");
    staff[m.key] = { id: row.id, pin: m.pin };
  }

  const deviceToken = generateDeviceToken();
  const [device] = await superDb
    .insert(schema.devices)
    .values({ merchantId, storeId: store.id, kind: "counter", tokenHash: hashDeviceToken(deviceToken) })
    .returning({ id: schema.devices.id });
  if (!device) throw new Error("fixture incomplète");

  return { merchantId, slug, storeId: store.id, otherStoreId: otherStore.id, deviceId: device.id, deviceToken, staff };
}
