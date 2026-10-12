import { createHash } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

// Jetons d'appareil, codes d'appairage, codes SMS, clés de limite de débit : SHA-256 en hexadécimal.
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

// PIN employé : argon2id (paramètres par défaut de @node-rs/argon2 : m=19 Mio, t=2, p=1).
export function hashPin(pin: string): Promise<string> {
  return hash(pin);
}

export function verifyPin(pinHash: string, pin: string): Promise<boolean> {
  return verify(pinHash, pin);
}
