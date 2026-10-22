// Clients du commerce vus par le patron (SPEC §6.4). Le patron est responsable du traitement :
// il voit les numéros (fiche, export), mais la liste ne les affiche que masqués.
import { and, desc, eq, ilike, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { translator } from "@/lib/i18n/catalog";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { ApiError, validationKey } from "@/lib/api/errors";
import { auditLogs, cards, customers, merchants, staff, transactions } from "@/lib/db/schema";
import { merchantPlanWithinTx, planHas } from "@/lib/billing/plans";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { adjust, type OperationResult } from "@/lib/loyalty/transactions";
import { normalizePhone } from "@/lib/phone";
import { audienceCondition, SEGMENTS, type Segment } from "./segments";

export function maskPhone(e164: string): string {
  return e164.length > 6 ? `${e164.slice(0, 4)}${"•".repeat(e164.length - 6)}${e164.slice(-2)}` : "••••";
}

// Curseur opaque : date de création + identifiant (ordre stable même à date égale).
function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString("base64url");
}

function decodeCursor(cursor: string): { createdAt: string; id: string } {
  const [createdAt, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  if (!createdAt || !id || Number.isNaN(Date.parse(createdAt)) || !/^[0-9a-f-]{36}$/.test(id)) {
    throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "cursor", message: validationKey("cursor") }] });
  }
  return { createdAt, id };
}

// Taille de chaque groupe (clients non anonymisés ayant une carte active ; « tous » : tous les clients).
async function segmentCounts(tx: Tx): Promise<Record<Segment, number>> {
  const [row] = await tx.execute<Record<Segment, number>>(sql`
    SELECT
      (SELECT count(*)::int FROM customers WHERE deleted_at IS NULL) AS "all",
      ${sql.join(
        SEGMENTS.filter((segment) => segment !== "all").map(
          (segment) => sql`count(DISTINCT cu.id) FILTER (WHERE ${audienceCondition(segment, { consentOnly: false })})::int AS ${sql.identifier(segment)}`,
        ),
        sql`, `,
      )}
    FROM cards c JOIN customers cu ON cu.id = c.customer_id`);
  return row ?? (Object.fromEntries(SEGMENTS.map((segment) => [segment, 0])) as Record<Segment, number>);
}

// Groupes (offre Pro) : filtre `segment` et, en première page, la taille de chaque groupe.
export async function listCustomers(
  merchantId: string,
  input: { search?: string; segment?: Segment; cursor?: string; limit: number },
): Promise<{ items: unknown[]; nextCursor: string | null; counts: Record<Segment, number> | null }> {
  return withMerchant(merchantId, async (tx) => {
    const segmentsAllowed = planHas(await merchantPlanWithinTx(tx), "segments");
    const segment = input.segment ?? "all";
    if (segment !== "all" && !segmentsAllowed) throw new ApiError(403, "PLAN_UPGRADE_REQUIRED");
    const conditions: (SQL | undefined)[] = [isNull(customers.deletedAt)];
    if (segment !== "all") {
      // « customers » (sans alias) désigne la ligne de la liste ; la sous-requête nomme les siens c et cu.
      conditions.push(sql`EXISTS (SELECT 1 FROM cards c JOIN customers cu ON cu.id = c.customer_id
        WHERE c.customer_id = "customers"."id" AND ${audienceCondition(segment, { consentOnly: false })})`);
    }
    if (input.search) {
      const [merchant] = await tx.select({ country: merchants.country }).from(merchants);
      const phone = normalizePhone(input.search, merchant?.country ?? "FR");
      const escaped = input.search.replace(/[\\%_]/g, (c) => `\\${c}`);
      conditions.push(phone ? eq(customers.phoneE164, phone) : ilike(customers.firstName, `${escaped}%`));
    }
    // Tri et curseur à la milliseconde : created_at est en microsecondes, une date JavaScript non.
    const createdMs = sql`date_trunc('milliseconds', ${customers.createdAt})`;
    if (input.cursor) {
      const { createdAt, id } = decodeCursor(input.cursor);
      conditions.push(
        or(sql`${createdMs} < ${createdAt}::timestamptz`, and(sql`${createdMs} = ${createdAt}::timestamptz`, lt(customers.id, id))),
      );
    }
    const rows = await tx
      .select({
        id: customers.id,
        firstName: customers.firstName,
        phoneE164: customers.phoneE164,
        consentMarketingAt: customers.consentMarketingAt,
        lastVisitAt: customers.lastVisitAt,
        createdAt: customers.createdAt,
        // Colonne qualifiée en clair : dans une sous-requête, Drizzle écrirait « "id" », lu comme c.id.
        balance: sql<number | null>`(SELECT c.balance FROM cards c WHERE c.customer_id = "customers"."id" AND c.status = 'active' ORDER BY c.created_at DESC LIMIT 1)`,
      })
      .from(customers)
      .where(and(...conditions))
      .orderBy(desc(createdMs), desc(customers.id))
      .limit(input.limit + 1);
    const page = rows.slice(0, input.limit);
    const last = page.at(-1);
    return {
      items: page.map(({ phoneE164, ...row }) => ({ ...row, phone: maskPhone(phoneE164), consentMarketing: row.consentMarketingAt !== null })),
      nextCursor: rows.length > input.limit && last ? encodeCursor(last.createdAt, last.id) : null,
      counts: segmentsAllowed && !input.cursor ? await segmentCounts(tx) : null,
    };
  });
}

export async function getCustomerDetail(merchantId: string, customerId: string) {
  return withMerchant(merchantId, async (tx) => {
    const [customer] = await tx
      .select({
        id: customers.id,
        firstName: customers.firstName,
        phoneE164: customers.phoneE164,
        email: customers.email,
        emailOptOutAt: customers.emailOptOutAt,
        birthday: customers.birthday,
        consentMarketingAt: customers.consentMarketingAt,
        lastVisitAt: customers.lastVisitAt,
        createdAt: customers.createdAt,
      })
      .from(customers)
      .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)));
    if (!customer) throw new ApiError(404, "CUSTOMER_NOT_FOUND");
    const customerCards = await tx
      .select({ id: cards.id, balance: cards.balance, goal: cards.goal, status: cards.status, createdAt: cards.createdAt })
      .from(cards)
      .where(eq(cards.customerId, customerId))
      .orderBy(desc(cards.createdAt));
    const history = await tx
      .select({
        id: transactions.id,
        type: transactions.type,
        delta: transactions.delta,
        method: transactions.method,
        reason: transactions.reason,
        createdAt: transactions.createdAt,
        voidedAt: transactions.voidedAt,
        staffName: staff.name,
      })
      .from(transactions)
      .innerJoin(cards, eq(cards.id, transactions.cardId))
      .leftJoin(staff, eq(staff.id, transactions.staffId))
      .where(eq(cards.customerId, customerId))
      .orderBy(desc(transactions.createdAt))
      .limit(50);
    return { ...customer, cards: customerCards, history };
  });
}

// Correction manuelle (SPEC §5.4) sur la carte active du client.
export async function adjustCustomer(
  merchantId: string,
  customerId: string,
  input: { delta: number; reason: string },
  actor: { userId: string; idempotencyKey: string },
): Promise<OperationResult> {
  const cardId = await withMerchant(merchantId, async (tx) => {
    const [card] = await tx
      .select({ id: cards.id })
      .from(cards)
      .innerJoin(customers, eq(customers.id, cards.customerId))
      .where(and(eq(cards.customerId, customerId), eq(cards.status, "active"), isNull(customers.deletedAt)))
      .orderBy(desc(cards.createdAt))
      .limit(1);
    return card?.id ?? null;
  });
  if (!cardId) throw new ApiError(404, "CUSTOMER_NOT_FOUND");
  return adjust(
    { merchantId, auditActor: `owner:${actor.userId}`, staffId: null, idempotencyKey: actor.idempotencyKey },
    { cardId, ...input },
  );
}

// Clients absents depuis `days` jours (au moins une visite, carte active), les plus anciens d'abord.
export async function listAtRiskCustomers(merchantId: string, days: number) {
  return withMerchant(merchantId, (tx) =>
    tx
      .select({
        id: customers.id,
        firstName: customers.firstName,
        lastVisitAt: customers.lastVisitAt,
        consentMarketing: sql<boolean>`${customers.consentMarketingAt} IS NOT NULL`,
        balance: cards.balance,
        goal: cards.goal,
      })
      .from(customers)
      .innerJoin(cards, and(eq(cards.customerId, customers.id), eq(cards.status, "active")))
      .where(
        and(isNull(customers.deletedAt), lt(customers.lastVisitAt, sql`now() - make_interval(days => ${days})`)),
      )
      .orderBy(customers.lastVisitAt)
      .limit(200),
  );
}

// Export CSV (owner) tracé dans l'audit. Les cellules commençant par = + - @ sont neutralisées
// (injection de formules dans un tableur). Exception : un numéro au format E.164 (« + » suivi de
// chiffres seulement) ne peut rien exécuter et reste intact.
function csvCell(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) && !/^\+\d{6,15}$/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

// En-têtes et séparateur dans la langue du patron (« ; » pour un tableur français, allemand…).
export async function exportCustomersCsv(merchantId: string, userId: string, locale: Locale = DEFAULT_LOCALE): Promise<string> {
  const t = translator(locale, "dashboard");
  const separator = t("customers.csv.separator");
  return withMerchant(merchantId, async (tx) => {
    const rows = await tx
      .select({
        firstName: customers.firstName,
        phoneE164: customers.phoneE164,
        email: customers.email,
        balance: cards.balance,
        goal: cards.goal,
        lastVisitAt: customers.lastVisitAt,
        createdAt: customers.createdAt,
        consentMarketingAt: customers.consentMarketingAt,
      })
      .from(customers)
      .leftJoin(cards, and(eq(cards.customerId, customers.id), eq(cards.status, "active")))
      .where(isNull(customers.deletedAt))
      .orderBy(customers.createdAt);
    await tx.insert(auditLogs).values({
      merchantId,
      actor: `owner:${userId}`,
      action: "customers.export",
      metadata: { rows: rows.length },
    });
    const header = (["firstName", "phone", "email", "balance", "goal", "lastVisit", "createdAt", "consent"] as const).map((column) =>
      t(`customers.csv.columns.${column}`),
    );
    const lines = rows.map((r) =>
      [
        r.firstName,
        r.phoneE164,
        r.email,
        r.balance,
        r.goal,
        r.lastVisitAt?.toISOString() ?? null,
        r.createdAt.toISOString(),
        r.consentMarketingAt?.toISOString() ?? null,
      ]
        .map(csvCell)
        .join(separator),
    );
    // BOM UTF-8 + séparateur de la langue : ouverture directe dans Excel.
    return `﻿${[header.map(csvCell).join(separator), ...lines].join("\r\n")}\r\n`;
  });
}
