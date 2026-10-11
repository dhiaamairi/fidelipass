// Sessions employé : PIN personnel (argon2id) → jeton aléatoire haché, valable 8 h, lié à l'appareil.
import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { auditLogs, devices, staff, staffSessions } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import type { AuthenticatedDevice } from "./device";
import { sha256Hex, verifyPin } from "./hashing";

export { hashPin } from "./hashing";

export const MAX_PIN_FAILURES = 5;
export const PIN_LOCK_MINUTES = 15;
export const STAFF_SESSION_HOURS = 8;

export type StaffRole = (typeof staff.$inferSelect)["role"];
export type StaffIdentity = { id: string; name: string; role: StaffRole; sessionId: string };

type LoginOutcome =
  | { kind: "ok"; sessionToken: string; expiresAt: Date; staff: { id: string; name: string; role: StaffRole } }
  | { kind: "invalid"; attemptsLeft: number }
  | { kind: "locked"; retryAfter: number };

// SPEC §6.1. Le compteur d'échecs est validé en base AVANT de répondre « PIN faux » :
// l'erreur est levée après la transaction, sinon le ROLLBACK effacerait l'échec.
export async function openStaffSession(
  device: AuthenticatedDevice,
  pin: string,
): Promise<{ sessionToken: string; expiresAt: Date; staff: { id: string; name: string; role: StaffRole } }> {
  const outcome = await withMerchant(device.merchantId, async (tx): Promise<LoginOutcome> => {
    // Verrou sur l'appareil : les essais simultanés sont comptés un par un.
    const [state] = await tx
      .select({
        pinFailures: devices.pinFailures,
        lockRemaining: sql<number>`GREATEST(0, ceil(extract(epoch FROM ${devices.lockedUntil} - now())))::int`,
      })
      .from(devices)
      .where(eq(devices.id, device.id))
      .for("update");
    if (!state) throw new ApiError(401, "DEVICE_UNKNOWN");
    if (state.lockRemaining > 0) return { kind: "locked", retryAfter: state.lockRemaining };

    const candidates = await tx
      .select({ id: staff.id, name: staff.name, role: staff.role, pinHash: staff.pinHash })
      .from(staff)
      .where(and(eq(staff.active, true), or(isNull(staff.storeId), eq(staff.storeId, device.storeId))));
    const verified = await Promise.all(candidates.map((c) => verifyPin(c.pinHash, pin)));
    const matches = candidates.filter((_, i) => verified[i]);

    if (matches.length === 1 && matches[0]) {
      const member = matches[0];
      await tx.update(devices).set({ pinFailures: 0, lockedUntil: null }).where(eq(devices.id, device.id));
      const sessionToken = randomBytes(32).toString("base64url");
      const [session] = await tx
        .insert(staffSessions)
        .values({
          merchantId: device.merchantId,
          deviceId: device.id,
          staffId: member.id,
          tokenHash: sha256Hex(sessionToken),
          expiresAt: sql`now() + make_interval(hours => ${STAFF_SESSION_HOURS})`,
        })
        .returning({ expiresAt: staffSessions.expiresAt });
      if (!session) throw new Error("session employé non créée");
      return {
        kind: "ok",
        sessionToken,
        expiresAt: session.expiresAt,
        staff: { id: member.id, name: member.name, role: member.role },
      };
    }

    if (matches.length > 1) {
      // Ne doit pas arriver (PIN unique par commerce, SPEC §6.4) : refus et alerte, sans pénaliser l'appareil.
      await tx.insert(auditLogs).values({
        merchantId: device.merchantId,
        actor: "system",
        action: "staff.pin_ambiguous",
        target: `device:${device.id}`,
        metadata: { staffIds: matches.map((m) => m.id) },
      });
      return { kind: "invalid", attemptsLeft: MAX_PIN_FAILURES - state.pinFailures };
    }

    const failures = state.pinFailures + 1;
    if (failures >= MAX_PIN_FAILURES) {
      await tx
        .update(devices)
        .set({ pinFailures: 0, lockedUntil: sql`now() + make_interval(mins => ${PIN_LOCK_MINUTES})` })
        .where(eq(devices.id, device.id));
      await tx.insert(auditLogs).values({
        merchantId: device.merchantId,
        actor: "system",
        action: "device.locked",
        target: `device:${device.id}`,
      });
      return { kind: "locked", retryAfter: PIN_LOCK_MINUTES * 60 };
    }
    await tx.update(devices).set({ pinFailures: failures }).where(eq(devices.id, device.id));
    return { kind: "invalid", attemptsLeft: MAX_PIN_FAILURES - failures };
  });

  if (outcome.kind === "locked") throw new ApiError(423, "DEVICE_LOCKED", { retryAfter: outcome.retryAfter });
  if (outcome.kind === "invalid") throw new ApiError(401, "INVALID_PIN", { attemptsLeft: outcome.attemptsLeft });
  return { sessionToken: outcome.sessionToken, expiresAt: outcome.expiresAt, staff: outcome.staff };
}

// Session valide = même appareil, non expirée, employé toujours actif.
export async function findStaffSession(tx: Tx, deviceId: string, token: string): Promise<StaffIdentity | null> {
  const [row] = await tx
    .select({ sessionId: staffSessions.id, id: staff.id, name: staff.name, role: staff.role })
    .from(staffSessions)
    .innerJoin(staff, eq(staff.id, staffSessions.staffId))
    .where(
      and(
        eq(staffSessions.tokenHash, sha256Hex(token)),
        eq(staffSessions.deviceId, deviceId),
        gt(staffSessions.expiresAt, sql`now()`),
        eq(staff.active, true),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function closeStaffSession(merchantId: string, sessionId: string): Promise<void> {
  await withMerchant(merchantId, (tx) => tx.delete(staffSessions).where(eq(staffSessions.id, sessionId)));
}
