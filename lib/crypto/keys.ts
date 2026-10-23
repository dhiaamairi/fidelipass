// Clés dérivées (HKDF-SHA256) de CUSTOMER_COOKIE_SECRET : une clé distincte par usage, pour qu'une
// fuite d'un usage ne compromette pas les autres.
import { hkdfSync } from "node:crypto";

export type KeyPurpose = "customer-cookie" | "otp-hash" | "outbox-seal" | "counter-qr" | "nfc-stand" | "card-resume" | "email-unsubscribe";

export function deriveKey(purpose: KeyPurpose): Buffer {
  const secret = process.env.CUSTOMER_COOKIE_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("CUSTOMER_COOKIE_SECRET manquant ou trop court (32 caractères minimum)");
  }
  return Buffer.from(hkdfSync("sha256", secret, "fidelipass", purpose, 32));
}
