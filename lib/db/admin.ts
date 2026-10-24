// ⚠️ ACCÈS HORS RLS — connexion DATABASE_URL_ADMIN (rôle BYPASSRLS).
// Ce fichier contient UNIQUEMENT les fonctions listées dans docs/SPEC_BACKEND.md §2
// (« Accès hors RLS »). Interdit d'y ajouter de la logique métier ou une fonction absente de
// cette liste sans accord explicite. Les recherches ne renvoient que des identifiants
// (et l'état strictement nécessaire) ; tout le reste se fait ensuite dans withMerchant.
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { createConnection, requireEnv, type Db } from "./client";
import { cards, devices, merchants, outboxEvents, pairingCodes, walletRegistrations } from "./schema";

const cache = globalThis as unknown as { fidelipassAdminConnection?: ReturnType<typeof createConnection> };

function adminDb(): Db {
  cache.fidelipassAdminConnection ??= createConnection(requireEnv("DATABASE_URL_ADMIN"));
  return cache.fidelipassAdminConnection.db;
}

export async function closeAdminDb(): Promise<void> {
  await cache.fidelipassAdminConnection?.sql.end();
  cache.fidelipassAdminConnection = undefined;
}

export async function findMerchantBySlug(slug: string): Promise<{ merchantId: string } | null> {
  const [row] = await adminDb()
    .select({ merchantId: merchants.id })
    .from(merchants)
    .where(eq(merchants.slug, slug))
    .limit(1);
  return row ?? null;
}

// MVP : un propriétaire = un commerce. S'il en existait plusieurs, on prend le plus ancien.
export async function findMerchantByOwnerUserId(userId: string): Promise<{ merchantId: string } | null> {
  const [row] = await adminDb()
    .select({ merchantId: merchants.id })
    .from(merchants)
    .where(eq(merchants.ownerUserId, userId))
    .orderBy(asc(merchants.createdAt))
    .limit(1);
  return row ?? null;
}

export async function findMerchantByStripeCustomerId(customerId: string): Promise<{ merchantId: string } | null> {
  const [row] = await adminDb()
    .select({ merchantId: merchants.id })
    .from(merchants)
    .where(eq(merchants.stripeCustomerId, customerId))
    .limit(1);
  return row ?? null;
}

export async function findDeviceByTokenHash(tokenHash: string): Promise<{
  deviceId: string;
  merchantId: string;
  storeId: string;
  revokedAt: Date | null;
} | null> {
  const [row] = await adminDb()
    .select({
      deviceId: devices.id,
      merchantId: devices.merchantId,
      storeId: devices.storeId,
      revokedAt: devices.revokedAt,
    })
    .from(devices)
    .where(eq(devices.tokenHash, tokenHash))
    .limit(1);
  return row ?? null;
}

// Ne vérifie ni l'expiration ni l'usage : c'est l'UPDATE atomique dans withMerchant qui décide (SPEC §6.1).
export async function findPairingCodeByHash(codeHash: string): Promise<{ merchantId: string } | null> {
  const [row] = await adminDb()
    .select({ merchantId: pairingCodes.merchantId })
    .from(pairingCodes)
    .where(eq(pairingCodes.codeHash, codeHash))
    .limit(1);
  return row ?? null;
}

export async function findCardByAppleSerial(serial: string): Promise<{ cardId: string; merchantId: string } | null> {
  const [row] = await adminDb()
    .select({ cardId: cards.id, merchantId: cards.merchantId })
    .from(cards)
    .where(eq(cards.appleSerial, serial))
    .limit(1);
  return row ?? null;
}

// Web service Apple : cartes d'un iPhone modifiées depuis `since` (tous commerces confondus,
// Apple n'envoie pas de jeton sur cette route). La route vérifie elle-même le passTypeId.
export async function listUpdatedSerialsForDevice(
  deviceLibraryId: string,
  since: Date | null,
): Promise<{ serialNumbers: string[]; lastUpdated: Date | null }> {
  const conditions = [eq(walletRegistrations.deviceLibraryId, deviceLibraryId), isNotNull(cards.appleSerial)];
  // updated_at est en microsecondes, l'étiquette renvoyée à Apple en millisecondes : on compare à la ms.
  if (since) conditions.push(sql`date_trunc('milliseconds', ${cards.updatedAt}) > ${since.toISOString()}::timestamptz`);
  const rows = await adminDb()
    .select({ serial: cards.appleSerial, updatedAt: cards.updatedAt })
    .from(walletRegistrations)
    .innerJoin(cards, eq(cards.id, walletRegistrations.cardId))
    .where(and(...conditions));
  const serialNumbers = rows.flatMap((r) => (r.serial ? [r.serial] : []));
  const lastUpdated = rows.reduce<Date | null>((max, r) => (max && max >= r.updatedAt ? max : r.updatedAt), null);
  return { serialNumbers, lastUpdated };
}

export async function listMerchantIds(): Promise<string[]> {
  const rows = await adminDb().select({ id: merchants.id }).from(merchants).orderBy(asc(merchants.createdAt));
  return rows.map((r) => r.id);
}

// ---------------------------------------------------------------------
// Outbox (SPEC §7.2) : opérations système, tous commerces confondus.
// ---------------------------------------------------------------------
export type ClaimedOutboxEvent = {
  id: number;
  merchantId: string;
  kind: string;
  payload: unknown;
  attempts: number;
};

// Réserve jusqu'à `limit` événements dus. SKIP LOCKED : deux traitements simultanés ne prennent
// jamais la même ligne. Le bail de 2 minutes fait réessayer un événement dont le traitement a planté.
// Un événement qui fait planter la fonction à chaque essai (délai dépassé, mémoire) ne passe jamais
// par le chemin d'erreur : après `maxAttempts` réservations, il est abandonné (`failed`) ici.
export async function claimOutboxEvents(limit: number, maxAttempts: number): Promise<{ events: ClaimedOutboxEvent[]; abandoned: number }> {
  const abandoned = await adminDb().execute(sql`
    UPDATE outbox_events
       SET status = 'failed', last_error = 'abandonné : le traitement s''est interrompu à chaque essai'
     WHERE status = 'pending' AND attempts >= ${maxAttempts} AND next_run_at <= now()
    RETURNING id`);
  const rows = await adminDb().execute<{
    id: string | number;
    merchant_id: string;
    kind: string;
    payload: unknown;
    attempts: number;
  }>(sql`
    UPDATE outbox_events
       SET attempts = attempts + 1, next_run_at = now() + interval '2 minutes'
     WHERE id IN (SELECT id FROM outbox_events
                   WHERE status = 'pending' AND next_run_at <= now() AND attempts < ${maxAttempts}
                   ORDER BY next_run_at
                   LIMIT ${limit}
                   FOR UPDATE SKIP LOCKED)
    RETURNING id, merchant_id, kind, payload, attempts`);
  const events = rows.map((r) => ({
    id: Number(r.id),
    merchantId: r.merchant_id,
    kind: r.kind,
    payload: r.payload,
    attempts: r.attempts,
  }));
  return { events, abandoned: abandoned.length };
}

// `scrubPayload` : ne garder que le gabarit (SMS, email) pour ne pas conserver téléphone ou adresse.
const scrubbed = sql`jsonb_build_object('template', ${outboxEvents.payload}->'template')`;

export async function completeOutboxEvent(id: number, options: { scrubPayload: boolean }): Promise<void> {
  await adminDb()
    .update(outboxEvents)
    .set({
      status: "done",
      doneAt: sql`now()`,
      lastError: null,
      ...(options.scrubPayload ? { payload: scrubbed } : {}),
    })
    .where(eq(outboxEvents.id, id));
}

// Purge technique quotidienne (SPEC §11) : outbox terminée depuis 30 jours, codes SMS et codes
// d'appairage expirés, compteurs de débit de plus d'un jour, sessions employé expirées.
export async function purgeTechnical(): Promise<Record<string, number>> {
  const db = adminDb();
  const count = (rows: unknown[]) => rows.length;
  return {
    outbox: count(await db.execute(sql`DELETE FROM outbox_events WHERE status = 'done' AND done_at < now() - interval '30 days' RETURNING 1`)),
    otpCodes: count(await db.execute(sql`DELETE FROM otp_codes WHERE expires_at < now() - interval '1 day' RETURNING 1`)),
    pairingCodes: count(await db.execute(sql`DELETE FROM pairing_codes WHERE expires_at < now() - interval '1 day' RETURNING 1`)),
    rateLimits: count(await db.execute(sql`DELETE FROM rate_limits WHERE window_start < now() - interval '1 day' RETURNING 1`)),
    staffSessions: count(await db.execute(sql`DELETE FROM staff_sessions WHERE expires_at < now() RETURNING 1`)),
  };
}

// `retryInSeconds` null : abandon définitif (status failed).
export async function failOutboxEvent(
  id: number,
  options: { retryInSeconds: number | null; error: string; scrubPayload: boolean },
): Promise<void> {
  const retry = options.retryInSeconds;
  await adminDb()
    .update(outboxEvents)
    .set(
      retry === null
        ? { status: "failed", lastError: options.error, ...(options.scrubPayload ? { payload: scrubbed } : {}) }
        : { status: "pending", lastError: options.error, nextRunAt: sql`now() + make_interval(secs => ${retry})` },
    )
    .where(eq(outboxEvents.id, id));
}

// ---------------------------------------------------------------------
// Administrateur de la plateforme (lib/admin/platform.ts, accès donné par ADMIN_EMAILS)
// ---------------------------------------------------------------------

export type AdminMerchantRow = {
  id: string;
  name: string;
  slug: string;
  ownerEmail: string;
  createdAt: Date;
  trialEndsAt: Date;
  suspendedAt: Date | null;
  plan: string | null;
  status: string | null;
  interval: string | null;
  currentPeriodEnd: Date | null;
  customers: number;
  visits30d: number;
  lastActivityAt: Date | null;
};

// Un résumé chiffré par commerce, sans AUCUNE donnée de client (ni prénom, ni téléphone, ni e-mail) :
// le commerçant reste responsable des données de ses clients, FidéliPass ne les regarde pas.
export async function adminMerchantSummaries(): Promise<AdminMerchantRow[]> {
  const rows = await adminDb().execute<{
    id: string;
    name: string;
    slug: string;
    owner_email: string;
    created_at: string;
    trial_ends_at: string;
    suspended_at: string | null;
    plan: string | null;
    status: string | null;
    interval: string | null;
    current_period_end: string | null;
    customers: number;
    visits_30d: number;
    last_activity_at: string | null;
  }>(sql`
    SELECT m.id, m.name, m.slug, m.owner_email, m.created_at, m.trial_ends_at, m.suspended_at,
           s.plan, s.status, s.interval, s.current_period_end,
           (SELECT count(*)::int FROM customers c WHERE c.merchant_id = m.id AND c.deleted_at IS NULL) AS customers,
           (SELECT count(*)::int FROM transactions t
             WHERE t.merchant_id = m.id AND t.type = 'earn' AND t.method NOT IN ('enroll', 'referral')
               AND t.voided_at IS NULL AND t.created_at >= now() - interval '30 days') AS visits_30d,
           (SELECT max(t.created_at) FROM transactions t WHERE t.merchant_id = m.id) AS last_activity_at
      FROM merchants m
      LEFT JOIN subscriptions s ON s.merchant_id = m.id
     ORDER BY m.created_at DESC`);
  const date = (value: string | null) => (value === null ? null : new Date(value));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    ownerEmail: r.owner_email,
    createdAt: new Date(r.created_at),
    trialEndsAt: new Date(r.trial_ends_at),
    suspendedAt: date(r.suspended_at),
    plan: r.plan,
    status: r.status,
    interval: r.interval,
    currentPeriodEnd: date(r.current_period_end),
    customers: r.customers,
    visits30d: r.visits_30d,
    lastActivityAt: date(r.last_activity_at),
  }));
}

export type AdminOutboxRow = { id: number; merchantId: string; kind: string; attempts: number; lastError: string | null; createdAt: Date };

// Événements de l'outbox en échec, tous commerces, et nombre d'événements en retard : identifiants,
// type et erreur seulement (l'erreur est déjà masquée ; le contenu, qui peut porter un téléphone ou
// une adresse, n'est jamais lu).
export async function adminOutboxHealth(limit: number): Promise<{ failed: AdminOutboxRow[]; overdue: number }> {
  const failed = await adminDb()
    .select({
      id: outboxEvents.id,
      merchantId: outboxEvents.merchantId,
      kind: outboxEvents.kind,
      attempts: outboxEvents.attempts,
      lastError: outboxEvents.lastError,
      createdAt: outboxEvents.createdAt,
    })
    .from(outboxEvents)
    .where(eq(outboxEvents.status, "failed"))
    .orderBy(sql`${outboxEvents.createdAt} DESC`)
    .limit(limit);
  const [late] = await adminDb().execute<{ n: number }>(
    sql`SELECT count(*)::int AS n FROM outbox_events WHERE status = 'pending' AND next_run_at < now() - interval '15 minutes'`,
  );
  return { failed, overdue: late?.n ?? 0 };
}
