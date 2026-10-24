-- =====================================================================
-- FidéliPass — schéma SQL de référence (PostgreSQL 15+, Supabase, région UE)
-- Source de vérité pour écrire lib/db/schema.ts (Drizzle).
-- Les migrations réelles sont générées par drizzle-kit ; la partie RLS
-- (section 4) est une migration écrite à la main.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Types
-- ---------------------------------------------------------------------
CREATE TYPE program_type    AS ENUM ('stamps', 'points');
CREATE TYPE staff_role      AS ENUM ('owner', 'manager', 'staff');
CREATE TYPE tx_type         AS ENUM ('earn', 'redeem', 'adjust');
CREATE TYPE tx_method       AS ENUM ('scan', 'phone', 'counter_qr', 'nfc', 'scanner_usb', 'dashboard', 'enroll', 'referral');
CREATE TYPE device_kind     AS ENUM ('counter', 'nfc_stand');
CREATE TYPE request_status  AS ENUM ('pending', 'confirmed', 'rejected', 'expired');
CREATE TYPE outbox_status   AS ENUM ('pending', 'done', 'failed');
CREATE TYPE sub_status      AS ENUM ('trialing', 'active', 'past_due', 'paused', 'canceled');
CREATE TYPE media_kind      AS ENUM ('logo', 'banner', 'backdrop');
CREATE TYPE gift_card_status AS ENUM ('active', 'canceled');
CREATE TYPE gift_card_op    AS ENUM ('sell', 'redeem', 'void');

-- ---------------------------------------------------------------------
-- 2. Tables métier
-- ---------------------------------------------------------------------
CREATE TABLE merchants (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                text NOT NULL,
  slug                text NOT NULL UNIQUE,              -- utilisé dans /[slug]
  owner_user_id       uuid NOT NULL,                     -- auth.users (Supabase)
  owner_email         text NOT NULL,                     -- copié de la session à la création (rapports, emails Stripe)
  country             char(2) NOT NULL DEFAULT 'FR',
  locale              text NOT NULL DEFAULT 'fr',        -- langue du patron (emails, Stripe) : fr, en, it, de, nl
  timezone            text NOT NULL DEFAULT 'Europe/Paris',
  logo_url            text,                              -- URL HTTPS publique (exigée par Google)
  stripe_customer_id  text UNIQUE,
  automations         jsonb NOT NULL DEFAULT '{}',       -- messages automatiques (lib/dashboard/automations.ts)
  terms_accepted_at   timestamptz,                       -- conditions générales + sous-traitance acceptées
  terms_version       text,                              -- version acceptée (lib/legal/entity.ts)
  google_review_url   text,                              -- lien « Demander des avis » de la fiche Google (Pro)
  suspended_at        timestamptz,                       -- bloqué par l'admin : tableau de bord en lecture seule
  gift_cards_enabled  boolean NOT NULL DEFAULT false,    -- vente de cartes cadeaux (Pro), coupée par défaut
  gift_card_validity_months integer NOT NULL DEFAULT 12, -- durée de validité d'une carte cadeau (3 à 36 mois)
  gift_card_presets   integer[] NOT NULL DEFAULT '{2000,3000,5000}', -- montants proposés au comptoir (centimes)
  trial_ends_at       timestamptz NOT NULL DEFAULT now() + interval '15 days', -- fin de l'essai (TRIAL_DAYS), prolongeable
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stores (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id    uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  name           text NOT NULL,
  address        text,
  lat            double precision,
  lng            double precision,
  opening_hours  jsonb,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE staff (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id      uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  store_id         uuid REFERENCES stores(id),
  name             text NOT NULL,
  role             staff_role NOT NULL DEFAULT 'staff',
  pin_hash         text NOT NULL,                        -- argon2id, jamais le PIN
  active           boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE devices (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id       uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  store_id          uuid NOT NULL REFERENCES stores(id),
  kind              device_kind NOT NULL,
  label             text,
  token_hash        text UNIQUE,                         -- sha256 du jeton d'appareil (32 octets aléatoires)
  nfc_uid           text UNIQUE,                         -- V3
  nfc_key_ref       text,                                -- V3, référence dans un coffre de secrets
  nfc_last_counter  integer NOT NULL DEFAULT 0,          -- V3
  pin_failures      integer NOT NULL DEFAULT 0,
  locked_until      timestamptz,
  last_seen_at      timestamptz,
  revoked_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE staff_sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id  uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  device_id    uuid NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  staff_id     uuid NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  token_hash   text NOT NULL UNIQUE,
  expires_at   timestamptz NOT NULL,                     -- 8 h max
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE programs (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id       uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  name              text NOT NULL,
  type              program_type NOT NULL DEFAULT 'stamps',
  goal              integer NOT NULL CHECK (goal > 0),   -- objectif des NOUVELLES cartes
  points_per_unit   numeric(8,2) NOT NULL DEFAULT 1,
  welcome_stamps    integer NOT NULL DEFAULT 0,
  cooldown_minutes  integer NOT NULL DEFAULT 120,
  max_per_day       integer NOT NULL DEFAULT 3,
  reward_label      text NOT NULL,                       -- « Coupe offerte »
  design            jsonb NOT NULL DEFAULT '{}',         -- design de la carte (lib/card-design/schema.ts)
  bonus_rules       jsonb NOT NULL DEFAULT '[]',         -- double tampon le mardi, etc. (lib/loyalty/bonus.ts)
  referral_enabled  boolean NOT NULL DEFAULT false,      -- option du commerçant : parrainage
  referral_bonus    integer NOT NULL DEFAULT 1 CHECK (referral_bonus BETWEEN 0 AND 100), -- au parrain ET au filleul
  ask_amount        boolean NOT NULL DEFAULT false,      -- option : montant facultatif au comptoir (tampons)
  google_class_id   text UNIQUE,
  active            boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id           uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  first_name            text NOT NULL,
  phone_e164            text NOT NULL,
  birthday              date,
  consent_marketing_at  timestamptz,                     -- NULL = pas de consentement
  last_visit_at         timestamptz,
  deleted_at            timestamptz,                     -- anonymisé
  locale                text NOT NULL DEFAULT 'fr',      -- langue de l'inscription (Wallet, notifications, SMS)
  email                 text,                            -- facultatif : messages de la carte, code de récupération
  email_opt_out_at      timestamptz,                     -- « Ne plus recevoir d'e-mails » (le code reste envoyé)
  referred_by_card_id   uuid,                            -- carte du parrain (FK ajoutée après cards)
  referral_rewarded_at  timestamptz,                     -- bonus de parrainage donné (une seule fois)
  created_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, phone_e164)
);

CREATE TABLE cards (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id       uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  program_id        uuid NOT NULL REFERENCES programs(id),
  customer_id       uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  qr_token          text NOT NULL UNIQUE,                -- 128 bits aléatoires, base64url
  goal              integer NOT NULL,                    -- copié du programme à la création, FIGÉ
  balance           integer NOT NULL DEFAULT 0,          -- cache = somme des transactions non annulées
  apple_serial      text UNIQUE,
  apple_auth_token  text,                                -- >= 16 caractères aléatoires
  google_object_id  text UNIQUE,
  last_message      text,
  referral_code     text,                                -- lien de parrainage /{slug}?ref=…, 48 bits aléatoires
  status            text NOT NULL DEFAULT 'active',      -- active | expired
  updated_at        timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (program_id, customer_id)
);
CREATE UNIQUE INDEX cards_merchant_referral_code_key ON cards (merchant_id, referral_code);
ALTER TABLE customers ADD CONSTRAINT customers_referred_by_card_id_fkey
  FOREIGN KEY (referred_by_card_id) REFERENCES cards(id) ON DELETE SET NULL;

CREATE TABLE rewards (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  program_id  uuid NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  label       text NOT NULL,
  cost        integer NOT NULL CHECK (cost > 0)
);

CREATE TABLE transactions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id      uuid NOT NULL REFERENCES merchants(id),
  store_id         uuid REFERENCES stores(id),
  card_id          uuid NOT NULL REFERENCES cards(id),
  type             tx_type NOT NULL,
  delta            integer NOT NULL,                     -- +1, +45, -10…
  amount           numeric(10,2),                        -- montant d'achat (programme à points)
  method           tx_method NOT NULL,
  staff_id         uuid REFERENCES staff(id),
  device_id        uuid REFERENCES devices(id),
  idempotency_key  text NOT NULL,
  reason           text,                                 -- obligatoire pour 'adjust'
  voided_at        timestamptz,
  voided_by        uuid REFERENCES staff(id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, idempotency_key)
);
CREATE INDEX transactions_card_time     ON transactions (card_id, created_at DESC);
CREATE INDEX transactions_merchant_time ON transactions (merchant_id, created_at DESC);
CREATE INDEX transactions_staff_time    ON transactions (staff_id, created_at DESC);

CREATE TABLE checkin_requests (                          -- V2 (NFC, QR comptoir)
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id  uuid NOT NULL REFERENCES merchants(id),
  store_id     uuid NOT NULL REFERENCES stores(id),
  card_id      uuid NOT NULL REFERENCES cards(id),
  method       tx_method NOT NULL,
  status       request_status NOT NULL DEFAULT 'pending',
  expires_at   timestamptz NOT NULL DEFAULT now() + interval '5 minutes',
  qr_slot      bigint,                                   -- QR du comptoir : créneau de 30 s scanné
  resolved_by  uuid REFERENCES staff(id),                -- employé qui a validé ou refusé
  resolved_at  timestamptz,
  transaction_id uuid REFERENCES transactions(id),       -- tampon créé à la validation
  created_at   timestamptz NOT NULL DEFAULT now()
);
-- Un client n'utilise qu'une fois chaque QR du comptoir ; la tablette lit les demandes de sa boutique.
CREATE UNIQUE INDEX checkin_requests_card_slot_key ON checkin_requests (card_id, qr_slot);
CREATE INDEX checkin_requests_store_status_idx ON checkin_requests (store_id, status, expires_at);

CREATE TABLE wallet_registrations (                      -- iPhone à prévenir (web service Apple)
  device_library_id  text NOT NULL,
  card_id            uuid NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  merchant_id        uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  push_token         text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (device_library_id, card_id)
);

CREATE TABLE push_subscriptions (                        -- notifications web de la carte (sans Wallet)
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id  uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  card_id      uuid NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  endpoint     text NOT NULL,                             -- PushSubscription.endpoint
  p256dh       text NOT NULL,                             -- clé publique du navigateur
  auth         text NOT NULL,                             -- secret d'authentification du navigateur
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX push_subscriptions_card_endpoint_key ON push_subscriptions (card_id, endpoint);

CREATE TABLE notification_quota (                        -- 3 notifications Google / carte / 24 h
  card_id      uuid NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  merchant_id  uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  sent_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_quota_card_time ON notification_quota (card_id, sent_at DESC);

CREATE TABLE campaigns (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id   uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  kind          text NOT NULL,                           -- broadcast | welcome | winback | almost | birthday
  segment       text NOT NULL DEFAULT 'all',
  header        text NOT NULL,
  body          text NOT NULL,
  scheduled_at  timestamptz,
  sent_at       timestamptz,
  recipients    integer,
  returned      integer,                                 -- clients revenus dans les 7 jours
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE campaign_deliveries (
  campaign_id  uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  card_id      uuid NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  merchant_id  uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  sent_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id, card_id)                     -- jamais deux fois le même message
);

CREATE TABLE offers (                                     -- offres limitées dans le temps (Pro)
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id       uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  title             text NOT NULL,                       -- « -10 % ce week-end »
  details           text,                                -- conditions
  starts_at         timestamptz NOT NULL DEFAULT now(),
  ends_at           timestamptz NOT NULL,
  once_per_customer boolean NOT NULL DEFAULT true,
  stopped_at        timestamptz,                         -- arrêtée avant la fin
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX offers_merchant_ends ON offers (merchant_id, ends_at);

CREATE TABLE offer_uses (                                 -- journal des utilisations (jamais modifié)
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id     uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  offer_id        uuid NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  card_id         uuid NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  staff_id        uuid REFERENCES staff(id),
  idempotency_key text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (merchant_id, idempotency_key)
);
CREATE INDEX offer_uses_offer_card ON offer_uses (offer_id, card_id);

CREATE TABLE gift_cards (                                 -- cartes cadeaux (Pro), anonymes
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id     uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  store_id        uuid REFERENCES stores(id),             -- boutique de la vente
  code            text NOT NULL,                         -- 10 caractères lisibles (ni 0, O, 1, I, L), seul secret
  initial_cents   integer NOT NULL,                      -- montant vendu, en centimes
  balance_cents   integer NOT NULL,                      -- CACHE = somme des opérations, recalculé à chaque écriture
  status          gift_card_status NOT NULL DEFAULT 'active',
  expires_at      timestamptz NOT NULL,                  -- début du jour qui suit la fin de validité
  canceled_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gift_cards_code UNIQUE (merchant_id, code),
  CONSTRAINT gift_cards_amount_check CHECK (initial_cents > 0 AND balance_cents BETWEEN 0 AND initial_cents)
);
CREATE INDEX gift_cards_merchant_created ON gift_cards (merchant_id, created_at);

CREATE TABLE gift_card_operations (                       -- journal des cartes cadeaux (jamais modifié)
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id        uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  gift_card_id       uuid NOT NULL REFERENCES gift_cards(id) ON DELETE CASCADE,
  kind               gift_card_op NOT NULL,              -- sell (+), redeem (−), void (opposé de la ligne annulée)
  delta_cents        integer NOT NULL,
  voids_operation_id uuid REFERENCES gift_card_operations(id) ON DELETE CASCADE,
  staff_id           uuid REFERENCES staff(id),
  store_id           uuid REFERENCES stores(id),
  device_id          uuid REFERENCES devices(id),
  idempotency_key    text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gift_card_operations_idempotency UNIQUE (merchant_id, idempotency_key),
  CONSTRAINT gift_card_operations_voids UNIQUE (voids_operation_id), -- une ligne ne s'annule qu'une fois
  CONSTRAINT gift_card_operations_kind_check CHECK (
    (kind = 'sell' AND delta_cents > 0 AND voids_operation_id IS NULL)
    OR (kind = 'redeem' AND delta_cents < 0 AND voids_operation_id IS NULL)
    OR (kind = 'void' AND delta_cents <> 0 AND voids_operation_id IS NOT NULL))
);
CREATE INDEX gift_card_operations_card ON gift_card_operations (gift_card_id, created_at);

CREATE TABLE subscriptions (
  merchant_id         uuid PRIMARY KEY REFERENCES merchants(id) ON DELETE CASCADE,
  stripe_sub_id       text UNIQUE,
  plan                text NOT NULL,                     -- essential | pro
  interval            text NOT NULL DEFAULT 'month',     -- month | year
  status              sub_status NOT NULL,
  stores_count        integer NOT NULL DEFAULT 1,
  current_period_end  timestamptz,
  trial_end           timestamptz,
  stripe_event_at     timestamptz,                       -- dernier événement Stripe appliqué (ordre)
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE media (                                      -- logo, bannière et photo de fond envoyés par le commerçant
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id   uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  kind          media_kind NOT NULL,
  content_type  text NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg')),
  width         int NOT NULL,
  height        int NOT NULL,
  bytes         bytea NOT NULL CHECK (octet_length(bytes) <= 1048576),
  sha256        char(64) NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_dimensions_check CHECK (width BETWEEN 1 AND 4096 AND height BETWEEN 1 AND 4096)
);
CREATE INDEX media_merchant ON media (merchant_id, created_at);

-- ---------------------------------------------------------------------
-- 3. Tables techniques (fiabilité, sécurité)
-- ---------------------------------------------------------------------
CREATE TABLE outbox_events (
  id           bigserial PRIMARY KEY,
  merchant_id  uuid NOT NULL,
  kind         text NOT NULL,                            -- wallet.apple.push | wallet.google.update | sms.send | email.send…
  payload      jsonb NOT NULL,
  status       outbox_status NOT NULL DEFAULT 'pending',
  attempts     integer NOT NULL DEFAULT 0,
  next_run_at  timestamptz NOT NULL DEFAULT now(),
  last_error   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  done_at      timestamptz
);
CREATE INDEX outbox_due ON outbox_events (next_run_at) WHERE status = 'pending';

CREATE TABLE processed_webhooks (                        -- événements Stripe déjà traités
  event_id     text PRIMARY KEY,
  processed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE otp_codes (                                 -- codes SMS de récupération de carte
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id  uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  phone_e164   text NOT NULL,
  code_hash    text NOT NULL,
  attempts     integer NOT NULL DEFAULT 0,
  expires_at   timestamptz NOT NULL,                     -- 10 min
  used_at      timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pairing_codes (                             -- appairage d'une tablette
  code_hash    text PRIMARY KEY,
  merchant_id  uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  store_id     uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  expires_at   timestamptz NOT NULL,                     -- 10 min
  used_at      timestamptz
);

CREATE TABLE rate_limits (                               -- compteur simple, fenêtre fixe
  key          text NOT NULL,
  window_start timestamptz NOT NULL,
  count        integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE TABLE audit_logs (
  id           bigserial PRIMARY KEY,
  merchant_id  uuid,
  actor        text NOT NULL,                            -- owner:<uuid> | staff:<uuid> | customer:<uuid> | system
  action       text NOT NULL,                            -- customer.erase | balance.adjust | device.revoke | export…
  target       text,
  metadata     jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE feature_flags (
  merchant_id  uuid NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  flag         text NOT NULL,
  enabled      boolean NOT NULL DEFAULT false,
  PRIMARY KEY (merchant_id, flag)
);

-- ---------------------------------------------------------------------
-- 4. Isolation entre commerçants (migration écrite à la main)
-- ---------------------------------------------------------------------
-- Rôle utilisé par l'application. Il ne contourne JAMAIS la RLS.
-- CREATE ROLE fidelipass_app LOGIN PASSWORD '<secret>' NOBYPASSRLS;
-- GRANT USAGE ON SCHEMA public TO fidelipass_app;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO fidelipass_app;
-- GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fidelipass_app;
-- Journal immuable (CLAUDE.md règle 2) : ni DELETE, ni UPDATE hors annulation.
-- REVOKE DELETE, UPDATE ON transactions FROM fidelipass_app;
-- GRANT UPDATE (voided_at, voided_by) ON transactions TO fidelipass_app;
-- REVOKE DELETE, UPDATE ON offer_uses FROM fidelipass_app;
-- REVOKE DELETE, UPDATE ON gift_card_operations FROM fidelipass_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'stores','staff','devices','staff_sessions','programs','customers','cards','rewards',
    'transactions','checkin_requests','wallet_registrations','notification_quota',
    'campaigns','campaign_deliveries','otp_codes','pairing_codes','feature_flags',
    'outbox_events','audit_logs','subscriptions','media','push_subscriptions','offers','offer_uses',
    'gift_cards','gift_card_operations'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY tenant_isolation ON %I
        USING (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid)
        WITH CHECK (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid)
    $p$, t);
  END LOOP;
END $$;

-- merchants : un commerçant ne voit que sa propre ligne
ALTER TABLE merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE merchants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON merchants
  USING (id = NULLIF(current_setting('app.merchant_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.merchant_id', true), '')::uuid);

-- outbox_events, audit_logs, subscriptions : sous RLS comme les autres.
--   L'application y écrit dans withMerchant (outbox, audit, webhook Stripe).
--   Le traitement de l'outbox (réservation, statut) et la purge passent par
--   lib/db/admin.ts (BYPASSRLS). Une ligne audit_logs avec merchant_id NULL
--   est invisible pour l'application.
-- processed_webhooks, rate_limits : pas de merchant_id, donc pas de RLS.
--   Les clés de rate_limits ne contiennent ni téléphone ni IP en clair (SHA-256).

-- ---------------------------------------------------------------------
-- 5. Requête de contrôle nocturne (doit renvoyer 0 ligne)
-- ---------------------------------------------------------------------
-- SELECT c.id, c.balance, COALESCE(SUM(t.delta), 0) AS computed
-- FROM cards c
-- LEFT JOIN transactions t ON t.card_id = c.id AND t.voided_at IS NULL
-- GROUP BY c.id
-- HAVING c.balance <> COALESCE(SUM(t.delta), 0);
--
-- Cartes cadeaux (même principe) :
-- SELECT g.id, g.balance_cents, COALESCE(SUM(o.delta_cents), 0) AS computed
-- FROM gift_cards g
-- LEFT JOIN gift_card_operations o ON o.gift_card_id = g.id
-- GROUP BY g.id
-- HAVING g.balance_cents <> COALESCE(SUM(o.delta_cents), 0);
