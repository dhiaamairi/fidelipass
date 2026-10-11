// POST et DELETE /api/v1/counter/staff-session, authentification de l'appareil (SPEC §2, §6.1, §13 test 14).
import { and, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { DELETE as logout, POST as login } from "@/app/api/v1/counter/staff-session/route";
import { generateDeviceToken, hashDeviceToken, revokeDevice } from "@/lib/auth/device";
import { sha256Hex } from "@/lib/auth/hashing";
import { auditLogs, devices, staff, staffSessions } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { createCounterFixture, type CounterFixture } from "../helpers/counter";
import { superDb, superSql, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";

setupTestDatabase();

let f: CounterFixture;

const loginWith = (pin: string, deviceToken = f.deviceToken) =>
  call(login, { method: "POST", headers: counterHeaders(deviceToken, { idempotencyKey: false }), body: { pin } });
const logoutWith = (session?: string, deviceToken = f.deviceToken) =>
  call(logout, { method: "DELETE", headers: counterHeaders(deviceToken, { session, idempotencyKey: false }) });

async function openSession(pin = f.staff.employee.pin): Promise<string> {
  const res = await loginWith(pin);
  expect(res.status).toBe(201);
  return String(res.body.sessionToken);
}

beforeEach(async () => {
  f = await createCounterFixture();
});

describe("ouverture de session par PIN", () => {
  it("PIN correct : session de 8 h, jeton stocké haché", async () => {
    const res = await loginWith(f.staff.employee.pin);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ staff: { id: f.staff.employee.id, name: "Employé", role: "staff" } });
    const hours = (new Date(String(res.body.expiresAt)).getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(7.9);
    expect(hours).toBeLessThanOrEqual(8.01); // horloges Node et PostgreSQL
    const [session] = await superDb.select().from(staffSessions);
    expect(session?.tokenHash).toBe(sha256Hex(String(res.body.sessionToken)));
  });

  it("un employé sans boutique (patron) se connecte sur n'importe quel appareil", async () => {
    expect((await loginWith(f.staff.owner.pin)).status).toBe(201);
  });

  it("refuse un employé d'une autre boutique et un employé désactivé", async () => {
    for (const pin of [f.staff.otherStore.pin, f.staff.inactive.pin]) {
      const res = await loginWith(pin);
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ error: { code: "INVALID_PIN" } });
    }
  });

  it("PIN faux : INVALID_PIN avec le nombre d'essais restants", async () => {
    expect((await loginWith("0000")).body).toMatchObject({ error: { code: "INVALID_PIN", attemptsLeft: 4 } });
    expect((await loginWith("0001")).body).toMatchObject({ error: { code: "INVALID_PIN", attemptsLeft: 3 } });
  });

  it("5 PIN faux : DEVICE_LOCKED pendant 15 minutes, même avec le bon PIN (SPEC §13 test 14)", async () => {
    for (let i = 0; i < 4; i++) expect((await loginWith("0000")).status).toBe(401);
    const locked = await loginWith("0000");
    expect(locked.status).toBe(423);
    expect(locked.body).toMatchObject({ error: { code: "DEVICE_LOCKED", retryAfter: 900 } });
    expect(locked.headers.get("Retry-After")).toBe("900");

    const stillLocked = await loginWith(f.staff.employee.pin);
    expect(stillLocked.status).toBe(423);
    const { retryAfter } = stillLocked.body.error as { retryAfter: number };
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(900);
    expect(await superDb.select().from(auditLogs).where(eq(auditLogs.action, "device.locked"))).toHaveLength(1);
  });

  it("le blocage expire et un succès remet le compteur à zéro", async () => {
    for (let i = 0; i < 5; i++) await loginWith("0000");
    await superDb.update(devices).set({ lockedUntil: sql`now() - interval '1 second'` }).where(eq(devices.id, f.deviceId));
    expect((await loginWith("0000")).body).toMatchObject({ error: { attemptsLeft: 4 } });
    await openSession();
    expect((await loginWith("0000")).body).toMatchObject({ error: { attemptsLeft: 4 } });
  });

  it("un PIN mal formé est refusé sans compter comme un échec", async () => {
    const res = await loginWith("12a4");
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT" } });
    const [device] = await superDb.select().from(devices).where(eq(devices.id, f.deviceId));
    expect(device?.pinFailures).toBe(0);
  });
});

describe("authentification de l'appareil", () => {
  it("sans jeton ou avec un jeton inconnu : DEVICE_UNKNOWN", async () => {
    const res = await call(login, { method: "POST", body: { pin: "1234" } });
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: "DEVICE_UNKNOWN" } });
    expect((await loginWith("1234", generateDeviceToken())).body).toMatchObject({ error: { code: "DEVICE_UNKNOWN" } });
    expect((await loginWith("1234", "pas-un-jeton")).body).toMatchObject({ error: { code: "DEVICE_UNKNOWN" } });
  });

  it("appareil révoqué : DEVICE_REVOKED, et ses sessions sont supprimées", async () => {
    const session = await openSession();
    const revoked = await withMerchant(f.merchantId, (tx) => revokeDevice(tx, f.deviceId, `owner:${f.staff.owner.id}`));
    expect(revoked).toBe(true);
    expect(await superDb.select().from(staffSessions)).toHaveLength(0);
    expect((await loginWith(f.staff.employee.pin)).body).toMatchObject({ error: { code: "DEVICE_REVOKED" } });
    expect((await logoutWith(session)).body).toMatchObject({ error: { code: "DEVICE_REVOKED" } });
    expect(await withMerchant(f.merchantId, (tx) => revokeDevice(tx, f.deviceId, "system"))).toBe(false);
  });

  it("met à jour last_seen_at", async () => {
    await loginWith(f.staff.employee.pin);
    const [device] = await superDb.select().from(devices).where(eq(devices.id, f.deviceId));
    expect(device?.lastSeenAt).not.toBeNull();
  });

  it("au-delà de 120 appels par minute : RATE_LIMITED", async () => {
    await superSql`
      INSERT INTO rate_limits (key, window_start, count)
      VALUES (${`device:${f.deviceId}`}, to_timestamp(floor(extract(epoch FROM now()) / 60) * 60), 120)`;
    const res = await loginWith(f.staff.employee.pin);
    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({ error: { code: "RATE_LIMITED" } });
  });
});

describe("session employé sur les routes du comptoir", () => {
  it("sans session : STAFF_SESSION_EXPIRED", async () => {
    const res = await logoutWith();
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: "STAFF_SESSION_EXPIRED" } });
  });

  it("déconnexion : la session ne fonctionne plus ensuite", async () => {
    const session = await openSession();
    expect((await logoutWith(session)).status).toBe(200);
    expect((await logoutWith(session)).body).toMatchObject({ error: { code: "STAFF_SESSION_EXPIRED" } });
  });

  it("session expirée : STAFF_SESSION_EXPIRED", async () => {
    const session = await openSession();
    await superDb.update(staffSessions).set({ expiresAt: sql`now() - interval '1 minute'` });
    expect((await logoutWith(session)).body).toMatchObject({ error: { code: "STAFF_SESSION_EXPIRED" } });
  });

  it("session d'un autre appareil : STAFF_SESSION_EXPIRED", async () => {
    const session = await openSession();
    const otherToken = generateDeviceToken();
    await superDb
      .insert(devices)
      .values({ merchantId: f.merchantId, storeId: f.storeId, kind: "counter", tokenHash: hashDeviceToken(otherToken) });
    expect((await logoutWith(session, otherToken)).body).toMatchObject({ error: { code: "STAFF_SESSION_EXPIRED" } });
  });

  it("employé désactivé après sa connexion : STAFF_SESSION_EXPIRED", async () => {
    const session = await openSession();
    await superDb
      .update(staff)
      .set({ active: false })
      .where(and(eq(staff.id, f.staff.employee.id), eq(staff.merchantId, f.merchantId)));
    expect((await logoutWith(session)).body).toMatchObject({ error: { code: "STAFF_SESSION_EXPIRED" } });
  });
});
