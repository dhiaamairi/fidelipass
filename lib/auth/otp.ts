// Codes de récupération de carte (SPEC §6.2) : 6 chiffres, 10 minutes, 5 essais, envoyés par e-mail
// si le client en a donné un (gratuit), sinon par SMS.
// Stockés uniquement hachés (HMAC avec une clé secrète : un code à 6 chiffres haché sans clé se
// retrouverait par force brute). Le code ne voyage vers le fournisseur SMS que chiffré (outbox).
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import { deriveKey } from "@/lib/crypto/keys";
import { seal } from "@/lib/crypto/seal";
import { findMerchantBySlug } from "@/lib/db/admin";
import { cards, customers, merchants, otpCodes } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { assertRateLimit, consumeRateLimit, rateLimitKeys } from "@/lib/fraud/rateLimit";
import { reportMessage } from "@/lib/monitoring";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { customerEmailConfigured } from "@/lib/notify/card-email";
import { enqueueOutbox } from "@/lib/outbox/enqueue";
import { normalizePhone } from "@/lib/phone";

export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;

function hashCode(merchantId: string, phoneE164: string, code: string): string {
  return createHmac("sha256", deriveKey("otp-hash")).update(`${merchantId}:${phoneE164}:${code}`).digest("hex");
}

// Numéro saisi → E.164 avec le pays du commerce.
export async function normalizeMerchantPhone(merchantId: string, rawPhone: string): Promise<string> {
  const phone = await withMerchant(merchantId, async (tx) => {
    const [merchant] = await tx.select({ country: merchants.country }).from(merchants);
    return normalizePhone(rawPhone, merchant?.country ?? "FR");
  });
  if (!phone) throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "phone", message: validationKey("phone") }] });
  return phone;
}

async function merchantIdFromSlug(slug: string): Promise<string> {
  const merchant = await findMerchantBySlug(slug);
  if (!merchant) throw new ApiError(404, "MERCHANT_NOT_FOUND");
  return merchant.merchantId;
}

// POST /public/otp/send : réponse identique que le numéro soit client ou non.
export async function sendRecoveryCode(slug: string, rawPhone: string, locale?: Locale, channel: OtpChannel = "auto"): Promise<void> {
  const merchantId = await merchantIdFromSlug(slug);
  await requestOtp(merchantId, await normalizeMerchantPhone(merchantId, rawPhone), locale, channel);
}

// POST /public/otp/verify : renvoie de quoi poser le cookie du client.
export async function verifyRecoveryCode(
  slug: string,
  rawPhone: string,
  code: string,
): Promise<{ merchantId: string; customerId: string; cardId: string }> {
  const merchantId = await merchantIdFromSlug(slug);
  const verified = await verifyOtp(merchantId, await normalizeMerchantPhone(merchantId, rawPhone), code);
  return { merchantId, ...verified };
}

// Limites SPEC §12 : 3 / heure et 10 / jour par numéro (la limite par IP est posée par la route).
export async function assertOtpPhoneLimits(phoneE164: string): Promise<void> {
  await assertRateLimit({ key: rateLimitKeys.phone("otp-hour", phoneE164), limit: 3, windowSeconds: 3600 });
  await assertRateLimit({ key: rateLimitKeys.phone("otp-day", phoneE164), limit: 10, windowSeconds: 86_400 });
}

// « auto » : par e-mail (gratuit) si le client en a donné un, sinon par SMS ; « sms » : SMS demandé
// par le client (pas accès à sa boîte mail).
export type OtpChannel = "auto" | "sms";

// Plafond par commerce et par jour, toutes demandes comptées (clients ou non) : quelqu'un qui
// connaît des numéros ne peut pas faire envoyer des SMS sans fin aux frais du commerce. Au-delà,
// rien n'est envoyé, sans le dire (une erreur révélerait quels numéros sont clients) ; signalé.
export const OTP_MERCHANT_DAILY_LIMIT = 100;

// N'envoie un code qu'à un client existant du commerce, sans jamais révéler s'il existe ni par
// quel moyen. Message dans la langue de la page qui le demande, sinon dans celle du client.
export async function requestOtp(merchantId: string, phoneE164: string, locale?: Locale, channel: OtpChannel = "auto"): Promise<void> {
  await assertOtpPhoneLimits(phoneE164);
  const daily = await consumeRateLimit({ key: rateLimitKeys.merchant("otp-day", merchantId), limit: OTP_MERCHANT_DAILY_LIMIT, windowSeconds: 86_400 });
  if (!daily.allowed) {
    reportMessage("otp_merchant_limit_reached", { merchantId });
    return;
  }
  await withMerchant(merchantId, async (tx) => {
    const [customer] = await tx
      .select({ id: customers.id, locale: customers.locale, email: customers.email, merchant: merchants.name })
      .from(customers)
      .innerJoin(merchants, eq(merchants.id, customers.merchantId))
      .where(and(eq(customers.phoneE164, phoneE164), isNull(customers.deletedAt)));
    if (!customer) return;

    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    await tx.insert(otpCodes).values({
      merchantId,
      phoneE164,
      codeHash: hashCode(merchantId, phoneE164, code),
      expiresAt: sql`now() + make_interval(mins => ${OTP_TTL_MINUTES})`,
    });
    const messageLocale = locale ?? (isLocale(customer.locale) ? customer.locale : undefined);
    if (channel === "auto" && customer.email && customerEmailConfigured()) {
      await enqueueOutbox(tx, "email.send", {
        to: customer.email,
        template: "otp",
        vars: { merchant: customer.merchant },
        sealed: seal(JSON.stringify({ code })),
        locale: messageLocale,
      });
      return;
    }
    await enqueueOutbox(tx, "sms.send", {
      phone: phoneE164,
      template: "otp",
      vars: {},
      sealed: seal(JSON.stringify({ code })),
      locale: messageLocale,
    });
  });
}

type VerifyOutcome =
  | { kind: "ok"; customerId: string; cardId: string }
  | { kind: "invalid" }
  | { kind: "expired" };

// Un essai faux est compté en base AVANT de répondre (l'erreur est levée après la transaction).
export async function verifyOtp(
  merchantId: string,
  phoneE164: string,
  code: string,
): Promise<{ customerId: string; cardId: string }> {
  const outcome = await withMerchant(merchantId, async (tx): Promise<VerifyOutcome> => {
    const [otp] = await tx
      .select({
        id: otpCodes.id,
        codeHash: otpCodes.codeHash,
        attempts: otpCodes.attempts,
        expired: sql<boolean>`${otpCodes.expiresAt} <= now()`,
      })
      .from(otpCodes)
      .where(and(eq(otpCodes.phoneE164, phoneE164), isNull(otpCodes.usedAt)))
      .orderBy(desc(otpCodes.createdAt))
      .limit(1)
      .for("update");
    if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) return { kind: "invalid" };
    if (otp.expired) return { kind: "expired" };

    const expected = Buffer.from(otp.codeHash, "hex");
    const received = Buffer.from(hashCode(merchantId, phoneE164, code), "hex");
    if (!timingSafeEqual(expected, received)) {
      await tx.update(otpCodes).set({ attempts: otp.attempts + 1 }).where(eq(otpCodes.id, otp.id));
      return { kind: "invalid" };
    }
    await tx.update(otpCodes).set({ usedAt: sql`now()` }).where(eq(otpCodes.id, otp.id));

    const [found] = await tx
      .select({ customerId: customers.id, cardId: cards.id })
      .from(customers)
      .innerJoin(cards, and(eq(cards.customerId, customers.id), eq(cards.status, "active")))
      .where(and(eq(customers.phoneE164, phoneE164), isNull(customers.deletedAt)))
      .orderBy(desc(cards.createdAt))
      .limit(1);
    return found ? { kind: "ok", ...found } : { kind: "invalid" };
  });

  if (outcome.kind === "expired") throw new ApiError(400, "OTP_EXPIRED");
  if (outcome.kind === "invalid") throw new ApiError(400, "OTP_INVALID");
  return { customerId: outcome.customerId, cardId: outcome.cardId };
}
