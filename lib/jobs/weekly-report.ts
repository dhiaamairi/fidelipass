// Rapport du lundi (SPEC §11) : mêmes requêtes que l'accueil du tableau de bord, semaine écoulée
// (lundi → lundi, dans le fuseau du commerce) comparée à la précédente. Envoi par l'outbox.
import { sql } from "drizzle-orm";
import { getOverview } from "@/lib/dashboard/overview";
import { merchants } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { enqueueOutbox } from "@/lib/outbox/enqueue";

const WEEK_MS = 7 * 86_400_000;

export function formatTrend(current: number, previous: number): string {
  if (previous === 0) return current === 0 ? "stable" : "en hausse";
  const change = Math.round(((current - previous) / previous) * 100);
  return change === 0 ? "stable" : `${change > 0 ? "+" : ""}${change} %`;
}

export type WeeklyReport = {
  weekStart: string;
  weekEnd: string;
  visits: number;
  visitsPrevious: number;
  newCustomers: number;
  rewards: number;
  winbackReturned: number;
  atRisk: number;
};

export async function buildWeeklyReport(merchantId: string): Promise<WeeklyReport> {
  const bounds = await withMerchant(merchantId, async (tx) => {
    const [row] = await tx.execute<{ week_start: Date; timezone: string }>(sql`
      SELECT (date_trunc('week', now() AT TIME ZONE m.timezone) AT TIME ZONE m.timezone) - interval '7 days' AS week_start,
             m.timezone
      FROM merchants m`);
    return row;
  });
  if (!bounds) throw new Error("commerce introuvable");
  const start = new Date(bounds.week_start);
  const end = new Date(start.getTime() + WEEK_MS);
  const current = await getOverview(merchantId, { from: start, to: end });
  const previous = await getOverview(merchantId, { from: new Date(start.getTime() - WEEK_MS), to: start });

  const extra = await withMerchant(merchantId, async (tx) => {
    const [row] = await tx.execute<{ returned: number; at_risk: number }>(sql`
      SELECT
        (SELECT count(DISTINCT d.card_id) FROM campaign_deliveries d
           JOIN campaigns ca ON ca.id = d.campaign_id AND ca.kind = 'winback'
           JOIN cards c ON c.id = d.card_id
           JOIN customers cu ON cu.id = c.customer_id
          WHERE d.sent_at >= ${start.toISOString()}::timestamptz - interval '30 days'
            AND cu.last_visit_at > d.sent_at
            AND cu.last_visit_at >= ${start.toISOString()}::timestamptz
            AND cu.last_visit_at < ${end.toISOString()}::timestamptz)::int AS returned,
        (SELECT count(*) FROM customers
          WHERE deleted_at IS NULL AND last_visit_at < now() - interval '30 days')::int AS at_risk`);
    return row;
  });

  const day = (date: Date) => date.toLocaleDateString("fr-FR", { timeZone: bounds.timezone });
  return {
    weekStart: day(start),
    weekEnd: day(new Date(end.getTime() - 1)),
    visits: current.visits,
    visitsPrevious: previous.visits,
    newCustomers: current.customers.new,
    rewards: current.rewards,
    winbackReturned: extra?.returned ?? 0,
    atRisk: extra?.at_risk ?? 0,
  };
}

export async function sendWeeklyReport(merchantId: string): Promise<WeeklyReport> {
  const report = await buildWeeklyReport(merchantId);
  await withMerchant(merchantId, async (tx) => {
    const [merchant] = await tx.select({ name: merchants.name, email: merchants.ownerEmail }).from(merchants);
    if (!merchant) return;
    await enqueueOutbox(tx, "email.send", {
      to: merchant.email,
      template: "weekly_report",
      vars: {
        merchant: merchant.name,
        weekStart: report.weekStart,
        weekEnd: report.weekEnd,
        visits: String(report.visits),
        visitsPrevious: String(report.visitsPrevious),
        trend: formatTrend(report.visits, report.visitsPrevious),
        newCustomers: String(report.newCustomers),
        rewards: String(report.rewards),
        winbackReturned: String(report.winbackReturned),
        atRisk: String(report.atRisk),
      },
    });
  });
  return report;
}
