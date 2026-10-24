// Abonnements du commerçant (SPEC §10) : Checkout, portail client, webhooks.
import type Stripe from "stripe";
import { eq } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import { requireEnv } from "@/lib/db/client";
import { findMerchantByStripeCustomerId } from "@/lib/db/admin";
import { appDb } from "@/lib/db/client";
import { pgError } from "@/lib/db/errors";
import { merchants, processedWebhooks, subscriptions } from "@/lib/db/schema";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { reportMessage } from "@/lib/monitoring";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { formatDate } from "@/lib/i18n/format";
import { enqueueOutbox } from "@/lib/outbox/enqueue";
import { stripeClient } from "./stripe-client";

export type Plan = "essential" | "pro";
export type BillingInterval = "month" | "year";
type SubStatus = (typeof subscriptions.$inferSelect)["status"];

const PRICE_ENV: Record<Plan, Record<BillingInterval, string>> = {
  essential: { month: "STRIPE_PRICE_ESSENTIAL_MONTH", year: "STRIPE_PRICE_ESSENTIAL_YEAR" },
  pro: { month: "STRIPE_PRICE_PRO_MONTH", year: "STRIPE_PRICE_PRO_YEAR" },
};

// Client Stripe du commerce : réutilisé s'il existe, sinon créé (clé d'idempotence Stripe :
// deux clics simultanés ne créent pas deux clients) et enregistré AVANT d'ouvrir une session.
type BillingCustomer = { customerId: string; hadSubscription: boolean; subscriptionStatus: SubStatus | null; trialEndsAt: Date };

async function ensureStripeCustomer(merchantId: string): Promise<BillingCustomer> {
  const merchant = await withMerchant(merchantId, async (tx) => {
    const [row] = await tx
      .select({ name: merchants.name, email: merchants.ownerEmail, customerId: merchants.stripeCustomerId, trialEndsAt: merchants.trialEndsAt })
      .from(merchants);
    const [subscription] = await tx.select({ status: subscriptions.status }).from(subscriptions);
    return row ? { ...row, subscriptionStatus: subscription?.status ?? null } : null;
  });
  if (!merchant) throw new ApiError(401, "UNAUTHENTICATED");
  const { subscriptionStatus, trialEndsAt } = merchant;
  const known = { hadSubscription: subscriptionStatus !== null, subscriptionStatus, trialEndsAt };
  if (merchant.customerId) return { customerId: merchant.customerId, ...known };
  const customer = await stripeClient().customers.create(
    { email: merchant.email, name: merchant.name, metadata: { merchant_id: merchantId } },
    { idempotencyKey: `customer-${merchantId}` },
  );
  await withMerchant(merchantId, (tx) =>
    tx.update(merchants).set({ stripeCustomerId: customer.id }).where(eq(merchants.id, merchantId)),
  );
  return { customerId: customer.id, ...known };
}

// Abonnement déjà en cours (essai Stripe, actif, paiement en retard) : un second Checkout créerait
// un second abonnement payant ; on change d'offre depuis le portail Stripe.
const LIVE_STATUSES = new Set<SubStatus>(["trialing", "active", "past_due"]);

// L'essai commence à l'inscription (merchants.trial_ends_at) : l'abonnement choisi pendant l'essai
// le termine à la même date, sans nouveaux TRIAL_DAYS. Stripe exige au moins 48 h d'essai restant ;
// en deçà, ou si le commerce a déjà eu un abonnement, le premier paiement a lieu tout de suite.
const STRIPE_MIN_TRIAL_MS = 48 * 3600 * 1000;

export function stripeTrialEnd(trialEndsAt: Date, hadSubscription: boolean, now: number = Date.now()): number | null {
  if (hadSubscription || trialEndsAt.getTime() - now < STRIPE_MIN_TRIAL_MS) return null;
  return Math.floor(trialEndsAt.getTime() / 1000);
}

// Stripe non configuré (développement local, ou oubli en production) : refus clair plutôt
// qu'une erreur 500 ; en production, l'oubli est signalé (Sentry).
function requireBilling(priceEnv?: string): void {
  if (process.env.STRIPE_SECRET_KEY && (priceEnv === undefined || process.env[priceEnv])) return;
  if (process.env.NODE_ENV === "production") reportMessage("billing_not_configured", priceEnv ? { priceEnv } : {});
  throw new ApiError(503, "BILLING_UNAVAILABLE");
}

// `locale` : langue du tableau de bord du patron (pages Stripe dans la même langue).
export async function createCheckoutSession(
  merchantId: string,
  input: { plan: Plan; interval: BillingInterval },
  locale: Locale = DEFAULT_LOCALE,
): Promise<{ url: string }> {
  requireBilling(PRICE_ENV[input.plan][input.interval]);
  const price = requireEnv(PRICE_ENV[input.plan][input.interval]);
  const { customerId, hadSubscription, subscriptionStatus, trialEndsAt } = await ensureStripeCustomer(merchantId);
  if (subscriptionStatus && LIVE_STATUSES.has(subscriptionStatus)) throw new ApiError(409, "SUBSCRIPTION_ACTIVE");
  const trialEnd = stripeTrialEnd(trialEndsAt, hadSubscription);
  const appUrl = requireEnv("APP_URL");
  const session = await stripeClient().checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price, quantity: 1 }],
    payment_method_collection: "if_required", // essai sans carte bancaire
    locale,
    subscription_data: {
      // Reste de l'essai gratuit, offert une seule fois par commerce. Sans moyen de paiement à la
      // fin de l'essai, l'abonnement passe en pause (comptoir et cartes restent actifs).
      ...(trialEnd === null
        ? {}
        : { trial_end: trialEnd, trial_settings: { end_behavior: { missing_payment_method: "pause" as const } } }),
      // Le metadata de la session n'est PAS recopié sur l'abonnement : celui-ci l'est.
      metadata: { merchant_id: merchantId, plan: input.plan, interval: input.interval },
    },
    metadata: { merchant_id: merchantId },
    success_url: `${appUrl}/dashboard/abonnement?checkout=ok`,
    cancel_url: `${appUrl}/dashboard/abonnement`,
  });
  if (!session.url) throw new Error("Stripe n'a pas renvoyé d'adresse de paiement");
  return { url: session.url };
}

export async function createPortalSession(merchantId: string, locale: Locale = DEFAULT_LOCALE): Promise<{ url: string }> {
  requireBilling();
  const { customerId } = await ensureStripeCustomer(merchantId);
  const session = await stripeClient().billingPortal.sessions.create({
    customer: customerId,
    locale,
    return_url: `${requireEnv("APP_URL")}/dashboard/abonnement`,
  });
  return { url: session.url };
}

// ---------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------
export function mapSubscriptionStatus(status: Stripe.Subscription.Status): SubStatus {
  switch (status) {
    case "trialing":
      return "trialing";
    case "active":
      return "active";
    case "past_due":
    case "incomplete":
      return "past_due";
    case "unpaid":
    case "paused":
      return "paused";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    default:
      return "past_due"; // statut inconnu ajouté par Stripe : accès maintenu, sans le bloquer
  }
}

function customerIdOf(value: string | { id: string } | null): string | null {
  return typeof value === "string" ? value : (value?.id ?? null);
}

// Offre lue sur le prix réellement facturé : un changement d'offre fait dans le portail Stripe
// change le prix mais pas le metadata posé au Checkout, qui ne sert qu'en dernier recours.
export function planOf(subscription: Stripe.Subscription): Plan {
  const priceId = subscription.items.data[0]?.price.id;
  if (priceId) {
    for (const plan of ["pro", "essential"] as const) {
      if (Object.values(PRICE_ENV[plan]).some((env) => process.env[env] === priceId)) return plan;
    }
  }
  return subscription.metadata.plan === "pro" ? "pro" : "essential";
}

// Un seul abonnement par commerce. Ignorés : un événement d'un autre abonnement que celui en cours
// (un ancien abonnement résilié qui arrive en retard), et un événement plus ancien que le dernier
// appliqué (Stripe ne garantit ni l'ordre ni l'unicité des envois).
async function upsertSubscription(tx: Tx, merchantId: string, subscription: Stripe.Subscription, deleted: boolean, eventCreated: number) {
  const eventAt = new Date(eventCreated * 1000);
  const [current] = await tx
    .select({ stripeSubId: subscriptions.stripeSubId, status: subscriptions.status, stripeEventAt: subscriptions.stripeEventAt })
    .from(subscriptions)
    .for("update");
  if (current?.stripeSubId && current.stripeSubId !== subscription.id && current.status !== "canceled") return;
  if (current?.stripeSubId === subscription.id && current.stripeEventAt && eventAt < current.stripeEventAt) return;

  const item = subscription.items.data[0];
  const values = {
    stripeSubId: subscription.id,
    plan: planOf(subscription),
    interval: item?.price.recurring?.interval === "year" ? "year" : "month",
    status: deleted ? ("canceled" as const) : mapSubscriptionStatus(subscription.status),
    // API Stripe récente : la fin de période est portée par la ligne d'abonnement.
    currentPeriodEnd: item?.current_period_end ? new Date(item.current_period_end * 1000) : null,
    trialEnd: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
    stripeEventAt: eventAt,
    updatedAt: new Date(),
  };
  await tx
    .insert(subscriptions)
    .values({ merchantId, ...values })
    .onConflictDoUpdate({ target: subscriptions.merchantId, set: values });
}

// Email dans la langue du commerce (celle choisie par le patron dans son tableau de bord).
async function emailOwner(
  tx: Tx,
  template: "payment_failed" | "trial_will_end",
  vars: (locale: Locale) => Record<string, string> = () => ({}),
) {
  const [merchant] = await tx.select({ name: merchants.name, email: merchants.ownerEmail, locale: merchants.locale }).from(merchants);
  if (!merchant) return;
  const locale = isLocale(merchant.locale) ? merchant.locale : DEFAULT_LOCALE;
  await enqueueOutbox(tx, "email.send", { to: merchant.email, template, vars: { merchant: merchant.name, ...vars(locale) }, locale });
}

async function merchantForEvent(event: Stripe.Event): Promise<string | null> {
  const object = event.data.object as { customer?: string | { id: string } | null; metadata?: Record<string, string> | null };
  const customerId = customerIdOf(object.customer ?? null);
  const byCustomer = customerId ? await findMerchantByStripeCustomerId(customerId) : null;
  if (byCustomer) return byCustomer.merchantId;
  const fromMetadata = object.metadata?.merchant_id;
  return fromMetadata && /^[0-9a-f-]{36}$/.test(fromMetadata) ? fromMetadata : null;
}

const HANDLED = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.trial_will_end",
  "invoice.paid",
  "invoice.payment_failed",
]);

export type WebhookOutcome = "processed" | "duplicate" | "ignored";

// Corps BRUT obligatoire pour la signature. Le marquage processed_webhooks et le traitement sont
// dans la même transaction : un échec n'enregistre rien, Stripe renverra l'événement.
export async function handleStripeWebhook(rawBody: string, signature: string | null): Promise<WebhookOutcome> {
  // Secret absent : erreur de configuration (signalée), pas une signature invalide.
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    reportMessage("billing_not_configured", { priceEnv: "STRIPE_WEBHOOK_SECRET" });
    throw new ApiError(503, "BILLING_UNAVAILABLE");
  }
  let event: Stripe.Event;
  try {
    if (!signature) throw new Error("signature absente");
    event = stripeClient().webhooks.constructEvent(rawBody, signature, secret);
  } catch {
    throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "stripe-signature", message: validationKey("stripeSignature") }] });
  }
  if (!HANDLED.has(event.type)) return "ignored";

  const merchantId = await merchantForEvent(event);
  if (!merchantId) {
    await appDb().insert(processedWebhooks).values({ eventId: event.id }).onConflictDoNothing();
    return "ignored";
  }
  try {
    return await withMerchant(merchantId, async (tx): Promise<WebhookOutcome> => {
      const [fresh] = await tx
        .insert(processedWebhooks)
        .values({ eventId: event.id })
        .onConflictDoNothing()
        .returning({ eventId: processedWebhooks.eventId });
      if (!fresh) return "duplicate";
      switch (event.type) {
        case "customer.subscription.created":
        case "customer.subscription.updated":
          await upsertSubscription(tx, merchantId, event.data.object, false, event.created);
          break;
        case "customer.subscription.deleted":
          await upsertSubscription(tx, merchantId, event.data.object, true, event.created);
          break;
        case "customer.subscription.trial_will_end": {
          const end = event.data.object.trial_end;
          await emailOwner(tx, "trial_will_end", (locale) => ({ trialEnd: end ? formatDate(locale, end * 1000) : "" }));
          break;
        }
        case "invoice.payment_failed":
          await emailOwner(tx, "payment_failed");
          break;
        default:
          break; // invoice.paid : l'état arrive par customer.subscription.updated
      }
      return "processed";
    });
  } catch (error) {
    // Commerce indiqué par le metadata mais inexistant : rien à faire, ne pas faire réessayer Stripe.
    if (pgError(error)?.code === "23503") return "ignored";
    throw error;
  }
}
