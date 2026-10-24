// Schéma Drizzle : traduction fidèle de db/schema.sql (sections 1 à 3), qui reste la source de vérité.
// La RLS (section 4) est dans une migration écrite à la main (drizzle/0001_rls.sql).
// Ne jamais utiliser `drizzle-kit push` : il ignore cette migration et pourrait désactiver la RLS.
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  bigserial,
  boolean,
  char,
  check,
  customType,
  date,
  doublePrecision,
  foreignKey,
  index,
  uniqueIndex,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { TRIAL_DAYS } from "../billing/offer";

// ---------------------------------------------------------------------
// 1. Types
// ---------------------------------------------------------------------
export const programType = pgEnum("program_type", ["stamps", "points"]);
export const staffRole = pgEnum("staff_role", ["owner", "manager", "staff"]);
export const txType = pgEnum("tx_type", ["earn", "redeem", "adjust"]);
export const txMethod = pgEnum("tx_method", [
  "scan",
  "phone",
  "counter_qr",
  "nfc",
  "scanner_usb",
  "dashboard",
  "enroll",
  "referral", // bonus de parrainage (parrain et filleul), au premier passage du filleul
]);
export const deviceKind = pgEnum("device_kind", ["counter", "nfc_stand"]);
export const requestStatus = pgEnum("request_status", ["pending", "confirmed", "rejected", "expired"]);
export const outboxStatus = pgEnum("outbox_status", ["pending", "done", "failed"]);
export const subStatus = pgEnum("sub_status", ["trialing", "active", "past_due", "paused", "canceled"]);
export const mediaKind = pgEnum("media_kind", ["logo", "banner", "backdrop"]);
export const giftCardStatus = pgEnum("gift_card_status", ["active", "canceled"]);
export const giftCardOp = pgEnum("gift_card_op", ["sell", "redeem", "void"]);

// Octets bruts d'une image (bytea) : Buffer côté Node, sans conversion.
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// ---------------------------------------------------------------------
// 2. Tables métier
// ---------------------------------------------------------------------
export const merchants = pgTable("merchants", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  ownerUserId: uuid("owner_user_id").notNull(),
  ownerEmail: text("owner_email").notNull(),
  country: char("country", { length: 2 }).notNull().default("FR"),
  locale: text("locale").notNull().default("fr"),
  timezone: text("timezone").notNull().default("Europe/Paris"),
  logoUrl: text("logo_url"),
  stripeCustomerId: text("stripe_customer_id").unique(),
  // Messages automatiques réglés par le patron (lib/dashboard/automations.ts) ; {} = textes par défaut.
  automations: jsonb("automations").notNull().default({}),
  // Acceptation des conditions générales et de l'accord de sous-traitance à la création du compte.
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
  termsVersion: text("terms_version"),
  // Lien « Demander des avis » de la fiche Google du commerce (offre Pro) : bouton sur la carte des
  // clients revenus au moins deux fois (lib/dashboard/reviews.ts).
  googleReviewUrl: text("google_review_url"),
  // Bloqué par l'administrateur de la plateforme (abus) : tableau de bord en lecture seule, relances
  // arrêtées ; le comptoir et les cartes des clients continuent, comme pour un impayé (règle 8).
  suspendedAt: timestamp("suspended_at", { withTimezone: true }),
  // Cartes cadeaux (offre Pro) : vente coupée par défaut, durée de validité en mois, montants proposés
  // au comptoir en centimes (lib/loyalty/gift-cards.ts).
  giftCardsEnabled: boolean("gift_cards_enabled").notNull().default(false),
  giftCardValidityMonths: integer("gift_card_validity_months").notNull().default(12),
  giftCardPresets: integer("gift_card_presets").array().notNull().default(sql`'{2000,3000,5000}'::integer[]`),
  // Fin de l'essai gratuit : TRIAL_DAYS après l'inscription, posée par la base. Prolongeable à la main
  // pour un commerce du pilote (docs/RUNBOOK.md). Sans abonnement passé cette date : tableau de bord
  // en lecture seule et relances arrêtées ; le comptoir et les cartes continuent (règle 8).
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true })
    .notNull()
    .default(sql.raw(`now() + interval '${TRIAL_DAYS} days'`)),
  createdAt: createdAt(),
});

export const stores = pgTable("stores", {
  id: uuid("id").primaryKey().defaultRandom(),
  merchantId: uuid("merchant_id")
    .notNull()
    .references(() => merchants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  address: text("address"),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  openingHours: jsonb("opening_hours"),
  createdAt: createdAt(),
});

export const staff = pgTable("staff", {
  id: uuid("id").primaryKey().defaultRandom(),
  merchantId: uuid("merchant_id")
    .notNull()
    .references(() => merchants.id, { onDelete: "cascade" }),
  storeId: uuid("store_id").references(() => stores.id),
  name: text("name").notNull(),
  role: staffRole("role").notNull().default("staff"),
  pinHash: text("pin_hash").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const devices = pgTable("devices", {
  id: uuid("id").primaryKey().defaultRandom(),
  merchantId: uuid("merchant_id")
    .notNull()
    .references(() => merchants.id, { onDelete: "cascade" }),
  storeId: uuid("store_id")
    .notNull()
    .references(() => stores.id),
  kind: deviceKind("kind").notNull(),
  label: text("label"),
  tokenHash: text("token_hash").unique(),
  nfcUid: text("nfc_uid").unique(),
  nfcKeyRef: text("nfc_key_ref"),
  nfcLastCounter: integer("nfc_last_counter").notNull().default(0),
  pinFailures: integer("pin_failures").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const staffSessions = pgTable("staff_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  merchantId: uuid("merchant_id")
    .notNull()
    .references(() => merchants.id, { onDelete: "cascade" }),
  deviceId: uuid("device_id")
    .notNull()
    .references(() => devices.id, { onDelete: "cascade" }),
  staffId: uuid("staff_id")
    .notNull()
    .references(() => staff.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const programs = pgTable(
  "programs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: programType("type").notNull().default("stamps"),
    goal: integer("goal").notNull(),
    pointsPerUnit: numeric("points_per_unit", { precision: 8, scale: 2 }).notNull().default(sql`1`),
    welcomeStamps: integer("welcome_stamps").notNull().default(0),
    cooldownMinutes: integer("cooldown_minutes").notNull().default(120),
    maxPerDay: integer("max_per_day").notNull().default(3),
    rewardLabel: text("reward_label").notNull(),
    design: jsonb("design").notNull().default({}),
    // Règles bonus (lib/loyalty/bonus.ts) : multiplicateur selon le jour et l'heure du commerce.
    bonusRules: jsonb("bonus_rules").notNull().default([]),
    // Options réglées par le commerçant, coupées par défaut.
    // Parrainage : tampons ou points offerts au parrain ET au filleul au premier passage du filleul.
    referralEnabled: boolean("referral_enabled").notNull().default(false),
    referralBonus: integer("referral_bonus").notNull().default(1),
    // Cartes à tampons : champ « montant de l'achat » (facultatif) au comptoir. Points : toujours demandé.
    askAmount: boolean("ask_amount").notNull().default(false),
    googleClassId: text("google_class_id").unique(),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    check("programs_goal_check", sql`${t.goal} > 0`),
    check("programs_referral_bonus_check", sql`${t.referralBonus} BETWEEN 0 AND 100`),
  ],
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    firstName: text("first_name").notNull(),
    phoneE164: text("phone_e164").notNull(),
    birthday: date("birthday"),
    consentMarketingAt: timestamp("consent_marketing_at", { withTimezone: true }),
    lastVisitAt: timestamp("last_visit_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    // Langue du client (celle de son inscription) : cartes Wallet, notifications et SMS.
    locale: text("locale").notNull().default("fr"),
    // E-mail facultatif (messages de la carte, code de récupération gratuit) ; désinscription datée.
    email: text("email"),
    emailOptOutAt: timestamp("email_opt_out_at", { withTimezone: true }),
    // Parrainage : carte du parrain (lien d'inscription) ; bonus donné une seule fois, daté.
    referredByCardId: uuid("referred_by_card_id").references((): AnyPgColumn => cards.id, { onDelete: "set null" }),
    referralRewardedAt: timestamp("referral_rewarded_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [unique("customers_merchant_id_phone_e164_key").on(t.merchantId, t.phoneE164)],
);

export const cards = pgTable(
  "cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    programId: uuid("program_id")
      .notNull()
      .references(() => programs.id),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    qrToken: text("qr_token").notNull().unique(),
    goal: integer("goal").notNull(),
    balance: integer("balance").notNull().default(0),
    appleSerial: text("apple_serial").unique(),
    appleAuthToken: text("apple_auth_token"),
    googleObjectId: text("google_object_id").unique(),
    lastMessage: text("last_message"),
    // Code du lien de parrainage (/{slug}?ref=…) : aléatoire, unique dans le commerce.
    referralCode: text("referral_code"),
    status: text("status").notNull().default("active"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("cards_program_id_customer_id_key").on(t.programId, t.customerId),
    uniqueIndex("cards_merchant_referral_code_key").on(t.merchantId, t.referralCode),
  ],
);

export const rewards = pgTable(
  "rewards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    programId: uuid("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    cost: integer("cost").notNull(),
  },
  (t) => [check("rewards_cost_check", sql`${t.cost} > 0`)],
);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id),
    storeId: uuid("store_id").references(() => stores.id),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id),
    type: txType("type").notNull(),
    delta: integer("delta").notNull(),
    amount: numeric("amount", { precision: 10, scale: 2 }),
    method: txMethod("method").notNull(),
    staffId: uuid("staff_id").references(() => staff.id),
    deviceId: uuid("device_id").references(() => devices.id),
    idempotencyKey: text("idempotency_key").notNull(),
    reason: text("reason"),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidedBy: uuid("voided_by").references(() => staff.id),
    createdAt: createdAt(),
  },
  (t) => [
    unique("transactions_merchant_id_idempotency_key_key").on(t.merchantId, t.idempotencyKey),
    index("transactions_card_time").on(t.cardId, t.createdAt.desc().nullsFirst()),
    index("transactions_merchant_time").on(t.merchantId, t.createdAt.desc().nullsFirst()),
    index("transactions_staff_time").on(t.staffId, t.createdAt.desc().nullsFirst()),
  ],
);

export const checkinRequests = pgTable(
  "checkin_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id),
    method: txMethod("method").notNull(),
    status: requestStatus("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true })
      .notNull()
      .default(sql`(now() + '00:05:00'::interval)`),
    // QR du comptoir : créneau de 30 s scanné (un client n'utilise qu'une fois chaque QR).
    qrSlot: bigint("qr_slot", { mode: "number" }),
    // Traitement par l'employé : qui, quand, et le tampon créé.
    resolvedBy: uuid("resolved_by").references(() => staff.id),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    transactionId: uuid("transaction_id").references(() => transactions.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("checkin_requests_card_slot_key").on(t.cardId, t.qrSlot),
    index("checkin_requests_store_status_idx").on(t.storeId, t.status, t.expiresAt),
  ],
);

export const walletRegistrations = pgTable(
  "wallet_registrations",
  {
    deviceLibraryId: text("device_library_id").notNull(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    pushToken: text("push_token").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.deviceLibraryId, t.cardId] })],
);

// Notifications web de la carte (sans Wallet) : un abonnement par navigateur ou écran d'accueil.
// endpoint, p256dh et auth viennent de PushSubscription ; supprimés à l'anonymisation du client.
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("push_subscriptions_card_endpoint_key").on(t.cardId, t.endpoint)],
);

export const notificationQuota = pgTable(
  "notification_quota",
  {
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notification_quota_card_time").on(t.cardId, t.sentAt.desc().nullsFirst())],
);

export const campaigns = pgTable("campaigns", {
  id: uuid("id").primaryKey().defaultRandom(),
  merchantId: uuid("merchant_id")
    .notNull()
    .references(() => merchants.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  segment: text("segment").notNull().default("all"),
  header: text("header").notNull(),
  body: text("body").notNull(),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  recipients: integer("recipients"),
  returned: integer("returned"),
  createdAt: createdAt(),
});

export const campaignDeliveries = pgTable(
  "campaign_deliveries",
  {
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.campaignId, t.cardId] })],
);

// Offres limitées dans le temps (offre Pro) : « -10 % ce week-end », « un café offert à la première
// visite »… Affichées sur la carte des clients pendant leur période, utilisées au comptoir.
export const offers = pgTable(
  "offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    details: text("details"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    oncePerCustomer: boolean("once_per_customer").notNull().default(true),
    stoppedAt: timestamp("stopped_at", { withTimezone: true }), // arrêtée avant la fin par le patron
    createdAt: createdAt(),
  },
  (t) => [index("offers_merchant_ends").on(t.merchantId, t.endsAt)],
);

// Chaque utilisation au comptoir (journal, jamais modifié) : une seule par client si l'offre le dit.
export const offerUses = pgTable(
  "offer_uses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id").references(() => staff.id),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique("offer_uses_idempotency").on(t.merchantId, t.idempotencyKey), index("offer_uses_offer_card").on(t.offerId, t.cardId)],
);

// Cartes cadeaux (offre Pro) : vendues au comptoir, payées en caisse, dépensées en plusieurs fois.
// Anonymes : le code (10 caractères lisibles, unique dans le commerce) est leur seul secret.
// balance_cents est un cache de la somme du journal gift_card_operations, recalculé à chaque écriture.
export const giftCards = pgTable(
  "gift_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    storeId: uuid("store_id").references(() => stores.id), // boutique de la vente
    code: text("code").notNull(),
    initialCents: integer("initial_cents").notNull(),
    balanceCents: integer("balance_cents").notNull(),
    status: giftCardStatus("status").notNull().default("active"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("gift_cards_code").on(t.merchantId, t.code),
    index("gift_cards_merchant_created").on(t.merchantId, t.createdAt),
    check("gift_cards_amount_check", sql`${t.initialCents} > 0 AND ${t.balanceCents} BETWEEN 0 AND ${t.initialCents}`),
  ],
);

// Journal des cartes cadeaux (jamais modifié ni supprimé par l'application) : vente (+), débit (−),
// annulation (opposé de la ligne annulée, une seule fois par ligne).
export const giftCardOperations = pgTable(
  "gift_card_operations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    giftCardId: uuid("gift_card_id")
      .notNull()
      .references(() => giftCards.id, { onDelete: "cascade" }),
    kind: giftCardOp("kind").notNull(),
    deltaCents: integer("delta_cents").notNull(),
    voidsOperationId: uuid("voids_operation_id"), // ligne annulée (clé étrangère nommée plus bas : 63 caractères au plus)
    staffId: uuid("staff_id").references(() => staff.id),
    storeId: uuid("store_id").references(() => stores.id),
    deviceId: uuid("device_id").references(() => devices.id),
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("gift_card_operations_idempotency").on(t.merchantId, t.idempotencyKey),
    unique("gift_card_operations_voids").on(t.voidsOperationId),
    foreignKey({ name: "gift_card_operations_voids_fk", columns: [t.voidsOperationId], foreignColumns: [t.id] }).onDelete("cascade"),
    index("gift_card_operations_card").on(t.giftCardId, t.createdAt),
    check(
      "gift_card_operations_kind_check",
      sql`(${t.kind} = 'sell' AND ${t.deltaCents} > 0 AND ${t.voidsOperationId} IS NULL)
        OR (${t.kind} = 'redeem' AND ${t.deltaCents} < 0 AND ${t.voidsOperationId} IS NULL)
        OR (${t.kind} = 'void' AND ${t.deltaCents} <> 0 AND ${t.voidsOperationId} IS NOT NULL)`,
    ),
  ],
);

export const subscriptions = pgTable("subscriptions", {
  merchantId: uuid("merchant_id")
    .primaryKey()
    .references(() => merchants.id, { onDelete: "cascade" }),
  stripeSubId: text("stripe_sub_id").unique(),
  plan: text("plan").notNull(),
  interval: text("interval").notNull().default("month"),
  status: subStatus("status").notNull(),
  storesCount: integer("stores_count").notNull().default(1),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  trialEnd: timestamp("trial_end", { withTimezone: true }),
  // Date (côté Stripe) du dernier événement appliqué : un événement plus ancien, arrivé en retard
  // ou rejoué, n'écrase pas un état plus récent.
  stripeEventAt: timestamp("stripe_event_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------------
// 3. Tables techniques (fiabilité, sécurité)
// ---------------------------------------------------------------------
export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    merchantId: uuid("merchant_id").notNull(),
    kind: text("kind").notNull(),
    payload: jsonb("payload").notNull(),
    status: outboxStatus("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error"),
    createdAt: createdAt(),
    doneAt: timestamp("done_at", { withTimezone: true }),
  },
  (t) => [index("outbox_due").on(t.nextRunAt).where(sql`${t.status} = 'pending'`)],
);

export const processedWebhooks = pgTable("processed_webhooks", {
  eventId: text("event_id").primaryKey(),
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const otpCodes = pgTable("otp_codes", {
  id: uuid("id").primaryKey().defaultRandom(),
  merchantId: uuid("merchant_id")
    .notNull()
    .references(() => merchants.id, { onDelete: "cascade" }),
  phoneE164: text("phone_e164").notNull(),
  codeHash: text("code_hash").notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const pairingCodes = pgTable("pairing_codes", {
  codeHash: text("code_hash").primaryKey(),
  merchantId: uuid("merchant_id")
    .notNull()
    .references(() => merchants.id, { onDelete: "cascade" }),
  storeId: uuid("store_id")
    .notNull()
    .references(() => stores.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

export const auditLogs = pgTable("audit_logs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  merchantId: uuid("merchant_id"),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  target: text("target"),
  metadata: jsonb("metadata"),
  createdAt: createdAt(),
});

export const featureFlags = pgTable(
  "feature_flags",
  {
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    flag: text("flag").notNull(),
    enabled: boolean("enabled").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.merchantId, t.flag] })],
);

// Images envoyées par le commerçant (logo, bannière de la carte), servies publiquement.
export const media = pgTable(
  "media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    kind: mediaKind("kind").notNull(),
    contentType: text("content_type").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    bytes: bytea("bytes").notNull(),
    sha256: char("sha256", { length: 64 }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("media_merchant").on(t.merchantId, t.createdAt),
    check("media_content_type_check", sql`${t.contentType} IN ('image/png', 'image/jpeg')`),
    check("media_size_check", sql`octet_length(${t.bytes}) <= 1048576`),
    check("media_dimensions_check", sql`${t.width} BETWEEN 1 AND 4096 AND ${t.height} BETWEEN 1 AND 4096`),
  ],
);
