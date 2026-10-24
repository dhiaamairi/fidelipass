// QR du comptoir (dossier initial §16) : la tablette affiche un QR qui change toutes les 30 s,
// signé HMAC (clé dérivée, lib/crypto/keys.ts). Le client le scanne avec son téléphone : une photo
// partagée ne sert plus au bout d'une minute. Le créneau précédent est accepté (scan à cheval).
import { createHmac, timingSafeEqual } from "node:crypto";
import { deriveKey } from "@/lib/crypto/keys";

export const QR_WINDOW_SECONDS = 30;
const SIGNATURE_LENGTH = 22; // 132 bits en base64url

export type CounterQr = { token: string; slot: number; expiresAt: Date };

export function qrSlot(now = Date.now()): number {
  return Math.floor(now / 1000 / QR_WINDOW_SECONDS);
}

function sign(storeId: string, slot: number): string {
  return createHmac("sha256", deriveKey("counter-qr")).update(`${storeId}.${slot}`).digest("base64url").slice(0, SIGNATURE_LENGTH);
}

// Jeton « <boutique>.<créneau>.<signature> », valable jusqu'à la fin du créneau suivant.
export function counterQr(storeId: string, now = Date.now()): CounterQr {
  const slot = qrSlot(now);
  return { token: `${storeId}.${slot}.${sign(storeId, slot)}`, slot, expiresAt: new Date((slot + 1) * QR_WINDOW_SECONDS * 1000) };
}

const TOKEN = /^([0-9a-f-]{36})\.(\d{1,12})\.([A-Za-z0-9_-]{22})$/;

// Boutique et créneau si le jeton est authentique et récent (créneau actuel ou précédent), sinon null.
export function verifyCounterQr(token: string, now = Date.now()): { storeId: string; slot: number } | null {
  const match = TOKEN.exec(token);
  if (!match) return null;
  const [, storeId, rawSlot, signature] = match;
  if (!storeId || !rawSlot || !signature) return null;
  const slot = Number(rawSlot);
  const current = qrSlot(now);
  if (slot < current - 1 || slot > current) return null;
  const expected = Buffer.from(sign(storeId, slot));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given) ? { storeId, slot } : null;
}
