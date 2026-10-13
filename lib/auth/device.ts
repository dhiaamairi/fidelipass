// Appareils du comptoir : jeton remis une seule fois à l'activation, stocké haché (SHA-256).
import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { bearerToken } from "@/lib/api/request";
import { findDeviceByTokenHash, findPairingCodeByHash } from "@/lib/db/admin";
import { auditLogs, devices, pairingCodes, staffSessions } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { sha256Hex } from "./hashing";

export type AuthenticatedDevice = { id: string; merchantId: string; storeId: string };

const DEVICE_TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/; // 32 octets en base64url

export function generateDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashDeviceToken(token: string): string {
  return sha256Hex(token);
}

export async function authenticateDevice(authorization: string | null): Promise<AuthenticatedDevice> {
  const token = bearerToken(authorization);
  if (!token || !DEVICE_TOKEN_FORMAT.test(token)) throw new ApiError(401, "DEVICE_UNKNOWN");
  const device = await findDeviceByTokenHash(hashDeviceToken(token));
  if (!device) throw new ApiError(401, "DEVICE_UNKNOWN");
  if (device.revokedAt) {
    await recordRevokedAttempt(device.merchantId, device.deviceId);
    throw new ApiError(401, "DEVICE_REVOKED");
  }
  return { id: device.deviceId, merchantId: device.merchantId, storeId: device.storeId };
}

// Tablette révoquée (perdue, volée) qui se connecte encore : alerte du patron (dossier initial §16),
// une trace par heure au plus pour ne pas remplir l'audit.
async function recordRevokedAttempt(merchantId: string, deviceId: string): Promise<void> {
  await withMerchant(merchantId, async (tx) => {
    await tx.execute(sql`
      INSERT INTO audit_logs (merchant_id, actor, action, target)
      SELECT ${merchantId}::uuid, 'system', 'device.revoked_attempt', ${`device:${deviceId}`}
      WHERE NOT EXISTS (
        SELECT 1 FROM audit_logs
        WHERE action = 'device.revoked_attempt' AND target = ${`device:${deviceId}`} AND created_at > now() - interval '1 hour'
      )`);
  });
}

// Tolère la saisie au clavier : espaces et tirets ignorés, majuscules.
export function normalizePairingCode(code: string): string {
  return code.replace(/[\s-]/g, "").toUpperCase();
}

// SPEC §6.1. Le code est consommé par un UPDATE atomique : deux activations simultanées
// du même code ne peuvent pas réussir toutes les deux.
export async function activateDevice(input: {
  pairingCode: string;
  label?: string;
}): Promise<{ deviceToken: string; deviceId: string; storeId: string }> {
  const codeHash = sha256Hex(normalizePairingCode(input.pairingCode));
  const code = await findPairingCodeByHash(codeHash);
  if (!code) throw new ApiError(400, "PAIRING_CODE_INVALID");

  const deviceToken = generateDeviceToken();
  const created = await withMerchant(code.merchantId, async (tx) => {
    const [consumed] = await tx
      .update(pairingCodes)
      .set({ usedAt: sql`now()` })
      .where(and(eq(pairingCodes.codeHash, codeHash), isNull(pairingCodes.usedAt), gt(pairingCodes.expiresAt, sql`now()`)))
      .returning({ storeId: pairingCodes.storeId });
    if (!consumed) return null;

    const [device] = await tx
      .insert(devices)
      .values({
        merchantId: code.merchantId,
        storeId: consumed.storeId,
        kind: "counter",
        label: input.label ?? null,
        tokenHash: hashDeviceToken(deviceToken),
      })
      .returning({ id: devices.id });
    if (!device) throw new Error("activation : appareil non créé");
    await tx.insert(auditLogs).values({
      merchantId: code.merchantId,
      actor: "system",
      action: "device.activate",
      target: `device:${device.id}`,
    });
    return { deviceId: device.id, storeId: consumed.storeId };
  });
  if (!created) throw new ApiError(400, "PAIRING_CODE_INVALID");
  return { deviceToken, ...created };
}

// last_seen_at mis à jour au plus une fois par minute (SPEC §2).
export async function touchDevice(tx: Tx, deviceId: string): Promise<void> {
  await tx
    .update(devices)
    .set({ lastSeenAt: sql`now()` })
    .where(
      and(
        eq(devices.id, deviceId),
        or(isNull(devices.lastSeenAt), lt(devices.lastSeenAt, sql`now() - interval '1 minute'`)),
      ),
    );
}

// Révocation (tableau de bord, étape 8) : le jeton haché est conservé pour répondre
// DEVICE_REVOKED, et non DEVICE_UNKNOWN, si l'appareil réessaie.
export async function revokeDevice(tx: Tx, deviceId: string, actor: string): Promise<boolean> {
  const [device] = await tx
    .update(devices)
    .set({ revokedAt: sql`now()` })
    .where(and(eq(devices.id, deviceId), isNull(devices.revokedAt)))
    .returning({ id: devices.id, merchantId: devices.merchantId });
  if (!device) return false;
  await tx.delete(staffSessions).where(eq(staffSessions.deviceId, deviceId));
  await tx.insert(auditLogs).values({
    merchantId: device.merchantId,
    actor,
    action: "device.revoke",
    target: `device:${deviceId}`,
  });
  return true;
}
