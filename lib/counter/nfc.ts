// Présentoir NFC (dossier initial §16, version simple) : un autocollant NFC posé au comptoir porte
// l'adresse `/q/{slug}?n=<jeton>`. Le client l'approche de son téléphone (iPhone : lecture native du
// lien ; Android : lien natif ou Web NFC depuis sa carte web) et une demande de tampon part vers la
// tablette, comme avec le QR du comptoir. L'autocollant ne peut pas changer toutes les 30 s : le
// jeton est fixe, c'est la validation par l'employé qui empêche un tampon à distance. Chaque
// présentoir est un appareil (`devices.kind = 'nfc_stand'`) : le désactiver rend son jeton inutile.
// Le jeton est signé (HMAC, clé dérivée « nfc-stand »), jamais stocké : il se recalcule pour
// réécrire un autocollant. Format compact (UUID en base64url) pour tenir sur un NTAG213.
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import { deriveKey } from "@/lib/crypto/keys";
import { auditLogs, devices, merchants, stores } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";

const PART = /^[A-Za-z0-9_-]{22}$/;

function sign(deviceId: string): string {
  return createHmac("sha256", deriveKey("nfc-stand")).update(`nfc-stand.${deviceId}`).digest("base64url").slice(0, 22);
}

function uuidToBase64url(uuid: string): string {
  return Buffer.from(uuid.replaceAll("-", ""), "hex").toString("base64url");
}

function base64urlToUuid(value: string): string {
  const hex = Buffer.from(value, "base64url").toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Jeton « <appareil en base64url>.<signature> » (45 caractères).
export function nfcStandToken(deviceId: string): string {
  return `${uuidToBase64url(deviceId)}.${sign(deviceId)}`;
}

// Identifiant du présentoir si le jeton est authentique, sinon null (la base dit ensuite s'il est actif).
export function verifyNfcStandToken(token: string): string | null {
  const [id, signature, extra] = token.split(".");
  if (!id || !signature || extra !== undefined || !PART.test(id) || !PART.test(signature)) return null;
  const deviceId = base64urlToUuid(id);
  const expected = Buffer.from(sign(deviceId));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given) ? deviceId : null;
}

// Chemin seulement : la page qui l'affiche y ajoute sa propre adresse (même domaine que l'application).
export function nfcStandPath(slug: string, deviceId: string): string {
  return `/q/${encodeURIComponent(slug)}?n=${nfcStandToken(deviceId)}`;
}

// Même fonction de l'offre Pro que le QR du comptoir : le client valide son passage depuis son téléphone.
export async function assertCheckinAllowed(tx: Tx): Promise<void> {
  if (!planHas(await merchantPlanWithinTx(tx), "counter_qr")) throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
}

// ---------------------------------------------------------------------
// Tablette : le présentoir de sa boutique, dans la même fenêtre que le QR client (un seul endroit
// pour tout ce que le client fait avec son téléphone). Un présentoir actif par boutique : le
// désactiver depuis le tableau de bord (autocollant perdu, lien recopié) en fait créer un nouveau.
// ---------------------------------------------------------------------
async function activeStand(tx: Tx, storeId: string): Promise<string | null> {
  const [stand] = await tx
    .select({ id: devices.id })
    .from(devices)
    .where(and(eq(devices.storeId, storeId), eq(devices.kind, "nfc_stand"), isNull(devices.revokedAt)))
    .orderBy(desc(devices.createdAt))
    .limit(1);
  return stand?.id ?? null;
}

async function merchantSlug(tx: Tx): Promise<string> {
  const [merchant] = await tx.select({ slug: merchants.slug }).from(merchants);
  if (!merchant) throw new ApiError(404, "MERCHANT_NOT_FOUND");
  return merchant.slug;
}

export async function counterNfcStand(merchantId: string, storeId: string): Promise<{ path: string | null }> {
  return withMerchant(merchantId, async (tx) => {
    await assertCheckinAllowed(tx);
    const standId = await activeStand(tx, storeId);
    return { path: standId ? nfcStandPath(await merchantSlug(tx), standId) : null };
  });
}

// Rejouable : le présentoir déjà actif est renvoyé tel quel. Deux tablettes de la même boutique à
// la fois : le verrou de la boutique fait attendre la seconde, qui trouve celui de la première.
export async function ensureCounterNfcStand(actor: { merchantId: string; storeId: string; staffId: string }): Promise<{ path: string }> {
  return withMerchant(actor.merchantId, async (tx) => {
    await assertCheckinAllowed(tx);
    await tx.select({ id: stores.id }).from(stores).where(eq(stores.id, actor.storeId)).for("update");
    const slug = await merchantSlug(tx);
    const existing = await activeStand(tx, actor.storeId);
    if (existing) return { path: nfcStandPath(slug, existing) };
    const [device] = await tx
      .insert(devices)
      .values({ merchantId: actor.merchantId, storeId: actor.storeId, kind: "nfc_stand" })
      .returning({ id: devices.id });
    if (!device) throw new Error("présentoir NFC non créé");
    await tx.insert(auditLogs).values({ merchantId: actor.merchantId, actor: `staff:${actor.staffId}`, action: "device.nfc_stand", target: `device:${device.id}` });
    return { path: nfcStandPath(slug, device.id) };
  });
}
