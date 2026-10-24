// Alertes de sécurité du tableau de bord (dossier initial §16, « Alerte patron »), calculées à la
// lecture sur les 7 derniers jours à partir du journal et de l'audit : rien n'est bloqué, le patron
// est prévenu. Offre Pro. Pas de téléphone dans les alertes, seulement le prénom (fiche client).
import { sql } from "drizzle-orm";
import { withMerchant, type Tx } from "@/lib/db/tenant";
import { staffActivityWithinTx } from "./team";

export const ALERT_DAYS = 7;
export const CARD_OPS_LIMIT = 5; // « carte au-delà de 5 opérations en 24 h »
export const VOIDS_ALERT = 3; // annulations par employé sur 7 jours
export const OTP_SPIKE_MIN = 10; // codes SMS en 24 h, et plus de 3 × la moyenne des 30 jours avant
export const CHECKIN_REJECTS_ALERT = 5; // demandes par QR du comptoir refusées en 24 h

export type AlertKind = "card_volume" | "staff_volume" | "pin_locks" | "voids" | "high_amount" | "otp_spike" | "revoked_device" | "checkin_rejects";

export type DashboardAlert = {
  kind: AlertKind;
  severity: "high" | "medium";
  at: string; // dernière occurrence
  count: number;
  customer?: { id: string; firstName: string };
  staff?: { id: string; name: string };
  device?: { id: string; label: string | null };
  amount?: number;
  average?: number;
};

const iso = (value: Date | string) => new Date(value).toISOString();

// Même carte créditée en boucle : plus de 5 opérations du comptoir (tampons, récompenses, annulées
// comprises) dans une fenêtre glissante de 24 h. Les corrections du patron ne comptent pas.
async function cardVolume(tx: Tx): Promise<DashboardAlert[]> {
  const rows = await tx.execute<{ customer_id: string; first_name: string; max_ops: number; last_at: Date }>(sql`
    WITH ops AS (
      SELECT t.card_id, t.created_at,
        count(*) OVER (PARTITION BY t.card_id ORDER BY t.created_at
          RANGE BETWEEN interval '24 hours' PRECEDING AND CURRENT ROW) AS n
      FROM transactions t
      WHERE t.created_at > now() - make_interval(days => ${ALERT_DAYS + 1})
        AND t.type IN ('earn', 'redeem') AND t.method NOT IN ('enroll', 'referral')
    )
    SELECT cu.id AS customer_id, cu.first_name, max(o.n)::int AS max_ops, max(o.created_at) AS last_at
    FROM ops o
    JOIN cards c ON c.id = o.card_id
    JOIN customers cu ON cu.id = c.customer_id
    WHERE o.n > ${CARD_OPS_LIMIT} AND o.created_at > now() - make_interval(days => ${ALERT_DAYS})
    GROUP BY cu.id, cu.first_name
    ORDER BY last_at DESC
    LIMIT 20`);
  return rows.map((r) => ({
    kind: "card_volume",
    severity: "high",
    at: iso(r.last_at),
    count: r.max_ops,
    customer: { id: r.customer_id, firstName: r.first_name },
  }));
}

// Employé atypique (plus de 3 × la moyenne des autres) et annulations répétées.
async function staffAlerts(tx: Tx): Promise<DashboardAlert[]> {
  const activity = await staffActivityWithinTx(tx, ALERT_DAYS);
  const now = new Date().toISOString();
  return activity.staff.flatMap((s): DashboardAlert[] => [
    ...(s.alert
      ? [{ kind: "staff_volume" as const, severity: "high" as const, at: now, count: s.earns, average: s.othersAverage, staff: { id: s.id, name: s.name } }]
      : []),
    ...(s.voids >= VOIDS_ALERT ? [{ kind: "voids" as const, severity: "medium" as const, at: now, count: s.voids, staff: { id: s.id, name: s.name } }] : []),
  ]);
}

// Blocages après 5 PIN faux (blocages répétés : priorité haute) et tablette révoquée qui insiste.
async function deviceAlerts(tx: Tx): Promise<DashboardAlert[]> {
  const rows = await tx.execute<{ action: string; device_id: string; label: string | null; n: number; last_at: Date }>(sql`
    SELECT a.action, d.id AS device_id, d.label, count(*)::int AS n, max(a.created_at) AS last_at
    FROM audit_logs a
    JOIN devices d ON a.target = 'device:' || d.id::text
    WHERE a.action IN ('device.locked', 'device.revoked_attempt') AND a.created_at > now() - make_interval(days => ${ALERT_DAYS})
    GROUP BY a.action, d.id, d.label
    ORDER BY last_at DESC`);
  return rows.map((r) => ({
    kind: r.action === "device.locked" ? "pin_locks" : "revoked_device",
    severity: r.action === "device.revoked_attempt" || r.n >= 2 ? "high" : "medium",
    at: iso(r.last_at),
    count: r.n,
    device: { id: r.device_id, label: r.label },
  }));
}

// Passages de plus de 1 000 € (alerte écrite par l'ajout de points, SPEC §5.1).
async function highAmounts(tx: Tx): Promise<DashboardAlert[]> {
  const rows = await tx.execute<{ customer_id: string; first_name: string; amount: string; created_at: Date }>(sql`
    SELECT cu.id AS customer_id, cu.first_name, a.metadata->>'amount' AS amount, a.created_at
    FROM audit_logs a
    JOIN cards c ON a.target = 'card:' || c.id::text
    JOIN customers cu ON cu.id = c.customer_id
    WHERE a.action = 'fraud.high_amount' AND a.created_at > now() - make_interval(days => ${ALERT_DAYS})
    ORDER BY a.created_at DESC
    LIMIT 20`);
  return rows.map((r) => ({
    kind: "high_amount",
    severity: "medium",
    at: iso(r.created_at),
    count: 1,
    amount: Number(r.amount),
    customer: { id: r.customer_id, firstName: r.first_name },
  }));
}

// Pic de codes SMS (récupération de carte) : coûteux, et signe possible d'abus.
async function otpSpike(tx: Tx): Promise<DashboardAlert[]> {
  const [row] = await tx.execute<{ last_day: number; previous: number; last_at: Date | null }>(sql`
    SELECT
      count(*) FILTER (WHERE created_at > now() - interval '24 hours')::int AS last_day,
      count(*) FILTER (WHERE created_at <= now() - interval '24 hours' AND created_at > now() - interval '31 days')::int AS previous,
      max(created_at) AS last_at
    FROM otp_codes
    WHERE created_at > now() - interval '31 days'`);
  if (!row?.last_at) return [];
  const average = row.previous / 30;
  if (row.last_day < OTP_SPIKE_MIN || row.last_day <= 3 * average) return [];
  return [{ kind: "otp_spike", severity: "medium", at: iso(row.last_at), count: row.last_day, average: Math.round(average * 10) / 10 }];
}

// Demandes par QR du comptoir refusées en série : QR photographié et partagé, ou abus.
async function checkinRejects(tx: Tx): Promise<DashboardAlert[]> {
  const [row] = await tx.execute<{ n: number; last_at: Date | null }>(sql`
    SELECT count(*)::int AS n, max(resolved_at) AS last_at FROM checkin_requests
    WHERE status = 'rejected' AND resolved_at > now() - interval '24 hours'`);
  if (!row?.last_at || row.n < CHECKIN_REJECTS_ALERT) return [];
  return [{ kind: "checkin_rejects", severity: "medium", at: iso(row.last_at), count: row.n }];
}

export async function listAlerts(merchantId: string): Promise<{ days: number; alerts: DashboardAlert[] }> {
  return withMerchant(merchantId, async (tx) => {
    const alerts = [
      ...(await cardVolume(tx)),
      ...(await staffAlerts(tx)),
      ...(await deviceAlerts(tx)),
      ...(await highAmounts(tx)),
      ...(await otpSpike(tx)),
      ...(await checkinRejects(tx)),
    ];
    // Priorité haute d'abord, puis les plus récentes.
    alerts.sort((a, b) => (a.severity === b.severity ? b.at.localeCompare(a.at) : a.severity === "high" ? -1 : 1));
    return { days: ALERT_DAYS, alerts };
  });
}
