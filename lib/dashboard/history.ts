// Historique de toutes les opérations du commerce (dossier initial §12, « transactions?store=&staff= ») :
// le journal tel quel, annulations comprises, filtrable par boutique, employé et type.
import { sql, type SQL } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import { withMerchant } from "@/lib/db/tenant";

export const HISTORY_TYPES = ["earn", "redeem", "adjust"] as const;

export type HistoryFilters = {
  storeId?: string;
  staffId?: string;
  type?: (typeof HISTORY_TYPES)[number];
  cursor?: string;
  limit: number;
};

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

type Row = {
  id: string;
  created_at: Date;
  type: string;
  delta: number;
  amount: string | null;
  method: string;
  reason: string | null;
  voided_at: Date | null;
  customer_id: string;
  first_name: string;
  deleted: boolean;
  staff_name: string | null;
  store_name: string | null;
  device_label: string | null;
};

export async function listTransactions(merchantId: string, filters: HistoryFilters) {
  return withMerchant(merchantId, async (tx) => {
    const conditions: SQL[] = [sql`TRUE`];
    if (filters.storeId) conditions.push(sql`t.store_id = ${filters.storeId}`);
    if (filters.staffId) conditions.push(sql`t.staff_id = ${filters.staffId}`);
    if (filters.type) conditions.push(sql`t.type = ${filters.type}`);
    // Tri et curseur à la milliseconde : created_at est en microsecondes, une date JavaScript non.
    if (filters.cursor) {
      const { createdAt, id } = decodeCursor(filters.cursor);
      conditions.push(sql`(date_trunc('milliseconds', t.created_at) < ${createdAt}::timestamptz
        OR (date_trunc('milliseconds', t.created_at) = ${createdAt}::timestamptz AND t.id < ${id}))`);
    }
    const rows = await tx.execute<Row>(sql`
      SELECT t.id, t.created_at, t.type, t.delta, t.amount, t.method, t.reason, t.voided_at,
             cu.id AS customer_id, cu.first_name, (cu.deleted_at IS NOT NULL) AS deleted,
             s.name AS staff_name, st.name AS store_name, d.label AS device_label
      FROM transactions t
      JOIN cards c ON c.id = t.card_id
      JOIN customers cu ON cu.id = c.customer_id
      LEFT JOIN staff s ON s.id = t.staff_id
      LEFT JOIN stores st ON st.id = t.store_id
      LEFT JOIN devices d ON d.id = t.device_id
      WHERE ${sql.join(conditions, sql` AND `)}
      ORDER BY date_trunc('milliseconds', t.created_at) DESC, t.id DESC
      LIMIT ${filters.limit + 1}`);
    const page = rows.slice(0, filters.limit);
    const last = page.at(-1);
    return {
      items: page.map((r) => ({
        id: r.id,
        createdAt: new Date(r.created_at).toISOString(),
        type: r.type,
        delta: r.delta,
        amount: r.amount === null ? null : Number(r.amount),
        method: r.method,
        reason: r.reason,
        voided: r.voided_at !== null,
        customer: { id: r.customer_id, firstName: r.first_name, deleted: r.deleted },
        staffName: r.staff_name,
        storeName: r.store_name,
        deviceLabel: r.device_label,
      })),
      nextCursor: rows.length > filters.limit && last ? encodeCursor(new Date(last.created_at), last.id) : null,
    };
  });
}
