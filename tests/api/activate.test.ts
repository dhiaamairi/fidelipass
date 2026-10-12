// POST /api/v1/devices/activate (SPEC §6.1, §13 test 16).
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as activate } from "@/app/api/v1/devices/activate/route";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { sha256Hex } from "@/lib/auth/hashing";
import { auditLogs, devices, pairingCodes } from "@/lib/db/schema";
import { createCounterFixture, type CounterFixture } from "../helpers/counter";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";

setupTestDatabase();

let f: CounterFixture;

async function createCode(code: string, expiresIn = "10 minutes"): Promise<void> {
  await superDb.insert(pairingCodes).values({
    codeHash: sha256Hex(code),
    merchantId: f.merchantId,
    storeId: f.storeId,
    expiresAt: sql`now() + ${expiresIn}::interval`,
  });
}

const activateWith = (pairingCode: string, ip = "198.51.100.1") =>
  call(activate, { method: "POST", body: { pairingCode, label: "Tablette comptoir" }, headers: { "x-forwarded-for": ip } });

beforeEach(async () => {
  f = await createCounterFixture();
});

describe("activation d'un appareil", () => {
  it("crée l'appareil et renvoie son jeton une seule fois, stocké haché", async () => {
    await createCode("ABCD1234");
    const res = await activateWith("ABCD1234");
    expect(res.status).toBe(201);
    const token = String(res.body.deviceToken);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(res.body.storeId).toBe(f.storeId);

    const [device] = await superDb.select().from(devices).where(eq(devices.id, String(res.body.deviceId)));
    expect(device).toMatchObject({ merchantId: f.merchantId, storeId: f.storeId, label: "Tablette comptoir" });
    expect(device?.tokenHash).toBe(sha256Hex(token));
    const [code] = await superDb.select().from(pairingCodes);
    expect(code?.usedAt).not.toBeNull();
    const audits = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "device.activate"));
    expect(audits).toHaveLength(1);
  });

  it("le jeton obtenu ouvre une session employé au comptoir", async () => {
    await createCode("ABCD1234");
    const token = String((await activateWith("ABCD1234")).body.deviceToken);
    const res = await call(login, {
      method: "POST",
      headers: counterHeaders(token, { idempotencyKey: false }),
      body: { pin: f.staff.employee.pin },
    });
    expect(res.status).toBe(201);
  });

  it("tolère minuscules, espaces et tirets dans la saisie", async () => {
    await createCode("ABCD1234");
    expect((await activateWith(" abcd-1234 ")).status).toBe(201);
  });

  it("refuse un code expiré", async () => {
    await createCode("ABCD1234", "-1 minute");
    const res = await activateWith("ABCD1234");
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: "PAIRING_CODE_INVALID" } });
  });

  it("refuse un code déjà utilisé", async () => {
    await createCode("ABCD1234");
    expect((await activateWith("ABCD1234")).status).toBe(201);
    const res = await activateWith("ABCD1234");
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: "PAIRING_CODE_INVALID" } });
  });

  it("refuse un code inconnu", async () => {
    const res = await activateWith("INCONNU1");
    expect(res.body).toMatchObject({ error: { code: "PAIRING_CODE_INVALID" } });
  });

  it("deux activations simultanées du même code : une seule réussit (SPEC §13 test 16)", async () => {
    await createCode("ABCD1234");
    const results = await Promise.all([activateWith("ABCD1234"), activateWith("ABCD1234")]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(await superDb.select().from(devices).where(eq(devices.label, "Tablette comptoir"))).toHaveLength(1);
  });

  it("refuse une entrée invalide en nommant le champ", async () => {
    const res = await call(activate, { method: "POST", body: { pairingCode: "" } });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "pairingCode" }] } });
  });

  it("limite à 10 essais par heure et par IP", async () => {
    for (let i = 0; i < 10; i++) expect((await activateWith(`FAUX${i}XYZ`, "198.51.100.9")).status).toBe(400);
    const res = await activateWith("FAUX10XYZ", "198.51.100.9");
    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({ error: { code: "RATE_LIMITED" } });
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await activateWith("FAUX11XYZ", "198.51.100.10")).status).toBe(400);
  });
});
