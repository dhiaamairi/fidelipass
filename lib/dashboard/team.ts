// Équipe, boutiques et appareils (SPEC §6.4), réservés au propriétaire.
import { randomInt } from "node:crypto";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import { normalizePairingCode, revokeDevice } from "@/lib/auth/device";
import { hashPin, sha256Hex, verifyPin } from "@/lib/auth/hashing";
import { merchantPlanWithinTx, STAFF_LIMIT } from "@/lib/billing/plans";
import { nfcStandPath } from "@/lib/counter/nfc";
import { auditLogs, devices, merchants, pairingCodes, staff, stores } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";

type StaffRole = (typeof staff.$inferSelect)["role"];
const staffColumns = {
  id: staff.id,
  name: staff.name,
  role: staff.role,
  storeId: staff.storeId,
  active: staff.active,
  createdAt: staff.createdAt,
};

// ---------------------------------------------------------------------
// Employés — PIN unique parmi les employés actifs du commerce (SPEC §6.4)
// ---------------------------------------------------------------------
async function assertPinAvailable(tx: Tx, pin: string, exceptStaffId?: string): Promise<void> {
  const others = await tx
    .select({ pinHash: staff.pinHash })
    .from(staff)
    .where(and(eq(staff.active, true), exceptStaffId ? ne(staff.id, exceptStaffId) : undefined));
  const taken = await Promise.all(others.map((o) => verifyPin(o.pinHash, pin)));
  if (taken.some(Boolean)) throw new ApiError(409, "PIN_ALREADY_USED");
}

// Verrou du commerce : deux créations simultanées avec le même PIN ne passent pas toutes les deux.
async function lockStaffWrites(tx: Tx): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended('staff:' || current_setting('app.merchant_id'), 0))`);
}

async function assertStoreExists(tx: Tx, storeId: string | null | undefined): Promise<void> {
  if (!storeId) return;
  const [store] = await tx.select({ id: stores.id }).from(stores).where(eq(stores.id, storeId));
  if (!store) throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "storeId", message: validationKey("unknownStore") }] });
}

// Offre Essentiel : 3 employés actifs au plus (dossier initial §4). Appelée sous lockStaffWrites,
// deux créations simultanées ne peuvent pas dépasser la limite.
async function assertStaffLimit(tx: Tx): Promise<void> {
  const limit = STAFF_LIMIT[await merchantPlanWithinTx(tx)];
  if (limit === null) return;
  const [row] = await tx.select({ count: sql<number>`count(*)::int` }).from(staff).where(eq(staff.active, true));
  if ((row?.count ?? 0) >= limit) throw new ApiError(403, "PLAN_LIMIT_REACHED");
}

export function listStaff(merchantId: string) {
  return withMerchant(merchantId, (tx) => tx.select(staffColumns).from(staff).orderBy(asc(staff.createdAt)));
}

export async function createStaff(
  merchantId: string,
  input: { name: string; role: StaffRole; storeId?: string | null; pin: string },
  userId: string,
) {
  return withMerchant(merchantId, async (tx) => {
    await lockStaffWrites(tx);
    await assertStaffLimit(tx);
    await assertStoreExists(tx, input.storeId);
    await assertPinAvailable(tx, input.pin);
    const [member] = await tx
      .insert(staff)
      .values({ merchantId, name: input.name, role: input.role, storeId: input.storeId ?? null, pinHash: await hashPin(input.pin) })
      .returning(staffColumns);
    if (!member) throw new Error("employé non créé");
    await tx.insert(auditLogs).values({ merchantId, actor: `owner:${userId}`, action: "staff.create", target: `staff:${member.id}` });
    return member;
  });
}

export async function updateStaff(
  merchantId: string,
  input: { id: string; name?: string; role?: StaffRole; storeId?: string | null; active?: boolean; pin?: string },
  userId: string,
) {
  return withMerchant(merchantId, async (tx) => {
    await lockStaffWrites(tx);
    const [current] = await tx.select({ active: staff.active }).from(staff).where(eq(staff.id, input.id));
    if (!current) throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "id", message: validationKey("unknownStaff") }] });
    await assertStoreExists(tx, input.storeId);
    const becomesActive = input.active ?? current.active;
    // Réactivation : l'ancien PIN n'est connu que haché (argon2 salé), impossible de vérifier qu'un
    // collègue ne l'a pas repris entre-temps. Un nouveau PIN est donc exigé.
    if (becomesActive && !current.active && !input.pin) {
      throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "pin", message: validationKey("pinRequiredToReactivate") }] });
    }
    if (becomesActive && !current.active) await assertStaffLimit(tx);
    if (becomesActive && input.pin) await assertPinAvailable(tx, input.pin, input.id);
    const { id, pin, ...fields } = input;
    const [member] = await tx
      .update(staff)
      .set({ ...fields, ...(pin ? { pinHash: await hashPin(pin) } : {}) })
      .where(eq(staff.id, id))
      .returning(staffColumns);
    await tx.insert(auditLogs).values({
      merchantId,
      actor: `owner:${userId}`,
      action: pin ? "staff.pin_change" : "staff.update",
      target: `staff:${id}`,
      metadata: { fields: Object.keys(fields) },
    });
    return member;
  });
}

// ---------------------------------------------------------------------
// Boutiques
// ---------------------------------------------------------------------
export type StoreInput = {
  name?: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  openingHours?: unknown;
};
const storeColumns = {
  id: stores.id,
  name: stores.name,
  address: stores.address,
  lat: stores.lat,
  lng: stores.lng,
  openingHours: stores.openingHours,
  createdAt: stores.createdAt,
};

export function listStores(merchantId: string) {
  return withMerchant(merchantId, (tx) => tx.select(storeColumns).from(stores).orderBy(asc(stores.createdAt)));
}

export function createStore(merchantId: string, input: StoreInput & { name: string }) {
  return withMerchant(merchantId, async (tx) => {
    const [store] = await tx.insert(stores).values({ merchantId, ...input }).returning(storeColumns);
    return store;
  });
}

export function updateStore(merchantId: string, input: StoreInput & { id: string }) {
  return withMerchant(merchantId, async (tx) => {
    const { id, ...fields } = input;
    const [store] = await tx.update(stores).set(fields).where(eq(stores.id, id)).returning(storeColumns);
    if (!store) throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "id", message: validationKey("unknownStore") }] });
    return store;
  });
}

// ---------------------------------------------------------------------
// Appareils et codes d'appairage
// ---------------------------------------------------------------------
// Un présentoir NFC actif montre son lien : de quoi réécrire un autocollant abîmé ou en poser un second.
export function listDevices(merchantId: string) {
  return withMerchant(merchantId, async (tx) => {
    const [merchant] = await tx.select({ slug: merchants.slug }).from(merchants);
    const rows = await tx
      .select({
        id: devices.id,
        label: devices.label,
        kind: devices.kind,
        storeId: devices.storeId,
        lastSeenAt: devices.lastSeenAt,
        revokedAt: devices.revokedAt,
        createdAt: devices.createdAt,
      })
      .from(devices)
      .orderBy(asc(devices.createdAt));
    return rows.map((row) => ({
      ...row,
      nfcPath: row.kind === "nfc_stand" && !row.revokedAt && merchant ? nfcStandPath(merchant.slug, row.id) : null,
    }));
  });
}

export async function updateDevice(merchantId: string, input: { id: string; label?: string; revoked?: true }, userId: string) {
  return withMerchant(merchantId, async (tx) => {
    const [device] = await tx.select({ id: devices.id }).from(devices).where(eq(devices.id, input.id));
    if (!device) throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "id", message: validationKey("unknownDevice") }] });
    if (input.label !== undefined) await tx.update(devices).set({ label: input.label }).where(eq(devices.id, input.id));
    if (input.revoked) await revokeDevice(tx, input.id, `owner:${userId}`);
    return { ok: true };
  });
}

// Alphabet sans caractères ambigus (0/O, 1/I/L) : le code est recopié à la main sur la tablette.
const PAIRING_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const PAIRING_CODE_TTL_MINUTES = 10;

export async function createPairingCode(merchantId: string, storeId: string, userId: string) {
  const raw = Array.from({ length: 8 }, () => PAIRING_ALPHABET[randomInt(PAIRING_ALPHABET.length)]).join("");
  return withMerchant(merchantId, async (tx) => {
    await assertStoreExists(tx, storeId);
    const [code] = await tx
      .insert(pairingCodes)
      .values({
        codeHash: sha256Hex(normalizePairingCode(raw)), // stocké haché, montré une seule fois
        merchantId,
        storeId,
        expiresAt: sql`now() + make_interval(mins => ${PAIRING_CODE_TTL_MINUTES})`,
      })
      .returning({ expiresAt: pairingCodes.expiresAt });
    await tx.insert(auditLogs).values({ merchantId, actor: `owner:${userId}`, action: "device.pairing_code", target: `store:${storeId}` });
    return { code: `${raw.slice(0, 4)}-${raw.slice(4)}`, expiresAt: code?.expiresAt };
  });
}

// ---------------------------------------------------------------------
// Activité des employés : tampons donnés sur N jours, alerte au-delà de 3 × la moyenne des autres
// ---------------------------------------------------------------------
export function staffActivity(merchantId: string, days: number) {
  return withMerchant(merchantId, (tx) => staffActivityWithinTx(tx, days));
}

export async function staffActivityWithinTx(tx: Tx, days: number) {
  // Sous-requêtes corrélées écrites en SQL : Drizzle n'y préfixe pas les colonnes par leur table.
  const rows = await tx.execute<{ id: string; name: string; role: StaffRole; earns: number; voids: number }>(sql`
    SELECT s.id, s.name, s.role,
      (SELECT count(*) FROM transactions t
        WHERE t.staff_id = s.id AND t.type = 'earn' AND t.method <> 'enroll' AND t.voided_at IS NULL
          AND t.created_at >= now() - make_interval(days => ${days}))::int AS earns,
      (SELECT count(*) FROM transactions t
        WHERE t.voided_by = s.id AND t.voided_at >= now() - make_interval(days => ${days}))::int AS voids
    FROM staff s
    WHERE s.active
    ORDER BY s.name`);
  // Chacun est comparé à la moyenne des AUTRES employés actifs : en l'incluant dans la moyenne,
  // l'alerte serait impossible dans une équipe de 3 personnes ou moins (e > 3·(e+o)/n exige n > 3).
  const total = rows.reduce((sum, r) => sum + r.earns, 0);
  const average = rows.length > 0 ? total / rows.length : 0;
  return {
    days,
    average: Math.round(average * 10) / 10,
    staff: rows.map((r) => {
      const othersAverage = rows.length > 1 ? (total - r.earns) / (rows.length - 1) : 0;
      return { ...r, othersAverage: Math.round(othersAverage * 10) / 10, alert: othersAverage > 0 && r.earns > 3 * othersAverage };
    }),
  };
}
