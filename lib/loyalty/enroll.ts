// Inscription d'un client (SPEC §5.5) : client + carte (objectif figé) + tampons de bienvenue +
// outbox (objet Google, message de bienvenue), dans une seule transaction.
import { randomBytes, randomUUID } from "node:crypto";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import type { CustomerSession } from "@/lib/auth/customer";
import { requestOtp } from "@/lib/auth/otp";
import { verifyTurnstile } from "@/lib/auth/turnstile";
import { findMerchantBySlug } from "@/lib/db/admin";
import { isUniqueViolation } from "@/lib/db/errors";
import { cards, customers, merchants, programs } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { enqueueOutbox } from "@/lib/outbox/enqueue";
import { normalizePhone } from "@/lib/phone";
import { cardView, grantWelcomeStampsWithinTx, type CardView, type TransactionActor } from "./transactions";

const CUSTOMER_PHONE_CONSTRAINT = "customers_merchant_id_phone_e164_key";

// `locale` : langue de l'interface au moment de l'inscription (cartes Wallet, notifications, SMS).
export type EnrollInput = {
  firstName: string;
  phone: string;
  consentMarketing: boolean;
  birthday?: { month: number; day: number };
  email?: string;
  referralCode?: string;
  locale?: Locale;
};

// L'année n'est pas demandée : l'anniversaire est rangé en 2000, année bissextile (29 février possible).
export function birthdayDate(birthday: { month: number; day: number } | undefined): string | null {
  return birthday ? `2000-${String(birthday.month).padStart(2, "0")}-${String(birthday.day).padStart(2, "0")}` : null;
}
type EnrollActor = Omit<TransactionActor, "idempotencyKey">;
type ActiveProgram = { id: string; goal: number; welcomeStamps: number };

// Deux inscriptions simultanées du même numéro : la seconde heurte la contrainte unique ;
// rejouée, elle trouve le client créé par la première.
async function retryOnDuplicatePhone<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (isUniqueViolation(error, CUSTOMER_PHONE_CONSTRAINT)) return run();
    throw error;
  }
}

async function normalizeForMerchant(tx: Tx, rawPhone: string): Promise<string> {
  const [merchant] = await tx.select({ country: merchants.country }).from(merchants);
  const phone = normalizePhone(rawPhone, merchant?.country ?? "FR");
  if (!phone) throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "phone", message: validationKey("phone") }] });
  return phone;
}

async function activeProgram(tx: Tx): Promise<ActiveProgram> {
  const [program] = await tx
    .select({ id: programs.id, goal: programs.goal, welcomeStamps: programs.welcomeStamps })
    .from(programs)
    .where(eq(programs.active, true))
    .orderBy(asc(programs.createdAt))
    .limit(1);
  if (!program) throw new ApiError(404, "MERCHANT_NOT_FOUND");
  return program;
}

async function findCustomerByPhone(tx: Tx, phoneE164: string): Promise<{ id: string } | null> {
  const [customer] = await tx
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.phoneE164, phoneE164), isNull(customers.deletedAt)));
  return customer ?? null;
}

// Carte active du parrain d'après le code de son lien (même commerce : RLS) ; inconnu → null.
async function findSponsorCard(tx: Tx, referralCode: string): Promise<string | null> {
  const [card] = await tx
    .select({ id: cards.id })
    .from(cards)
    .where(and(eq(cards.referralCode, referralCode), eq(cards.status, "active")));
  return card?.id ?? null;
}

async function createCard(tx: Tx, actor: EnrollActor, program: ActiveProgram, customerId: string) {
  const [card] = await tx
    .insert(cards)
    .values({
      merchantId: actor.merchantId,
      programId: program.id,
      customerId,
      qrToken: randomBytes(16).toString("base64url"), // 128 bits, jamais séquentiel
      goal: program.goal, // objectif FIGÉ (CLAUDE.md règle 7)
      appleSerial: randomUUID(),
      appleAuthToken: randomBytes(24).toString("base64url"),
      referralCode: randomBytes(6).toString("base64url"), // 48 bits, unique dans le commerce
    })
    .returning({ id: cards.id, qrToken: cards.qrToken, customerId: cards.customerId });
  if (!card) throw new Error("carte non créée");
  if (program.welcomeStamps > 0) await grantWelcomeStampsWithinTx(tx, actor, card, program.welcomeStamps);
  await enqueueOutbox(tx, "wallet.google.create", { cardId: card.id });
  await enqueueOutbox(tx, "message.welcome", { cardId: card.id });
  return card;
}

async function createCustomerWithCard(
  tx: Tx,
  actor: EnrollActor,
  program: ActiveProgram,
  input: {
    firstName: string;
    phoneE164: string;
    consentMarketing: boolean;
    birthday?: { month: number; day: number };
    email?: string;
    referralCode?: string;
    locale?: Locale;
  },
) {
  const [customer] = await tx
    .insert(customers)
    .values({
      merchantId: actor.merchantId,
      firstName: input.firstName,
      phoneE164: input.phoneE164,
      birthday: birthdayDate(input.birthday),
      // Consentement jamais coché par défaut, horodaté quand il est donné (CLAUDE.md règle 9).
      consentMarketingAt: input.consentMarketing ? sql`now()` : null,
      locale: input.locale ?? DEFAULT_LOCALE,
      email: input.email ?? null,
      referredByCardId: input.referralCode ? await findSponsorCard(tx, input.referralCode) : null,
    })
    .returning({ id: customers.id });
  if (!customer) throw new Error("client non créé");
  return createCard(tx, actor, program, customer.id);
}

// ---------------------------------------------------------------------
// Page publique d'un commerce
// ---------------------------------------------------------------------
export type PublicEnrollResult =
  | { status: "created"; cardId: string; session: CustomerSession }
  | { status: "otp_required"; phoneE164: string };

// Numéro déjà inscrit : on ne révèle rien du client ; la route envoie un code SMS de récupération.
export function enrollFromPublicPage(merchantId: string, input: EnrollInput): Promise<PublicEnrollResult> {
  return retryOnDuplicatePhone(() =>
    withMerchant(merchantId, async (tx): Promise<PublicEnrollResult> => {
      const phoneE164 = await normalizeForMerchant(tx, input.phone);
      const program = await activeProgram(tx);
      if (await findCustomerByPhone(tx, phoneE164)) return { status: "otp_required", phoneE164 };
      const actor: EnrollActor = { merchantId, storeId: null, deviceId: null, staff: null };
      const card = await createCustomerWithCard(tx, actor, program, { ...input, phoneE164 });
      return { status: "created", cardId: card.id, session: { customerId: card.customerId, merchantId } };
    }),
  );
}

// POST /public/enroll : anti-robot, commerce, inscription ; numéro connu → code SMS envoyé
// discrètement (une limite de débit atteinte ne doit rien révéler non plus).
export async function publicEnroll(
  input: EnrollInput & { slug: string; turnstileToken?: string },
  ip: string,
): Promise<PublicEnrollResult> {
  if (!(await verifyTurnstile(input.turnstileToken, ip))) {
    throw new ApiError(400, "INVALID_INPUT", {
      fields: [{ path: "turnstileToken", message: validationKey("turnstile") }],
    });
  }
  const merchant = await findMerchantBySlug(input.slug);
  if (!merchant) throw new ApiError(404, "MERCHANT_NOT_FOUND");
  const result = await enrollFromPublicPage(merchant.merchantId, input);
  if (result.status === "otp_required") {
    try {
      await requestOtp(merchant.merchantId, result.phoneE164, input.locale);
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "RATE_LIMITED")) throw error;
    }
  }
  return result;
}

// ---------------------------------------------------------------------
// Comptoir : l'employé inscrit le client présent (consentement demandé oralement, faux par défaut)
// ---------------------------------------------------------------------
export type CounterEnrollResult = {
  status: "created" | "existing";
  cardId: string;
  cardToken: string;
  card: CardView;
};

export function enrollAtCounter(actor: EnrollActor, input: EnrollInput): Promise<CounterEnrollResult> {
  return retryOnDuplicatePhone(() =>
    withMerchant(actor.merchantId, async (tx): Promise<CounterEnrollResult> => {
      const phoneE164 = await normalizeForMerchant(tx, input.phone);
      const program = await activeProgram(tx);
      const existing = await findCustomerByPhone(tx, phoneE164);
      if (existing) {
        // Le client est devant l'employé, qui peut déjà le retrouver par son numéro : on renvoie sa carte.
        const [card] = await tx
          .select({ id: cards.id, qrToken: cards.qrToken })
          .from(cards)
          .where(and(eq(cards.customerId, existing.id), eq(cards.status, "active")))
          .orderBy(desc(cards.createdAt))
          .limit(1);
        const found = card ?? (await createCard(tx, actor, program, existing.id));
        return { status: "existing", cardId: found.id, cardToken: found.qrToken, card: await cardView(tx, found.id) };
      }
      const card = await createCustomerWithCard(tx, actor, program, { ...input, phoneE164 });
      return { status: "created", cardId: card.id, cardToken: card.qrToken, card: await cardView(tx, card.id) };
    }),
  );
}
