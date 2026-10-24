// Espace administrateur de la plateforme (page /admin) : vue d'ensemble des commerces, essais,
// blocage d'un commerce, santé technique. Lectures transversales par lib/db/admin.ts (chiffres
// seulement, jamais de données de clients) ; chaque action passe par withMerchant(commerce visé) et
// laisse une trace « admin:<id> » dans le journal de ce commerce.
import { and, eq, sql } from "drizzle-orm";
import { ApiError, validationKey } from "@/lib/api/errors";
import { PLANS } from "@/lib/client/dashboard";
import { adminMerchantSummaries, adminOutboxHealth, type AdminMerchantRow, type AdminOutboxRow } from "@/lib/db/admin";
import { auditLogs, merchants, outboxEvents } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { integrationStatus, type Integration } from "@/lib/system/integrations";

const PAYING_STATUSES = new Set(["active", "past_due"]);
// SMS et e-mails en échec : leur contenu (numéro, adresse) a été effacé, un nouvel essai échouerait.
const NOT_RETRYABLE = new Set(["sms.send", "email.send"]);

export type PlatformOverview = {
  totals: {
    merchants: number;
    inTrial: number;
    trialEnded: number; // sans abonnement, essai terminé
    paying: number;
    suspended: number;
    mrr: number; // revenu mensuel récurrent (€ HT) des abonnements actifs ou en retard de paiement
    customers: number;
    visits30d: number;
  };
  merchants: (AdminMerchantRow & { inTrial: boolean })[];
  integrations: Record<Integration, boolean>;
  outbox: { failed: (AdminOutboxRow & { retryable: boolean })[]; overdue: number };
};

function monthlyPrice(plan: string | null, interval: string | null): number {
  const price = PLANS.find((p) => p.id === plan);
  if (!price) return 0;
  return interval === "year" ? Math.round((price.year / 12) * 100) / 100 : price.month;
}

export async function getPlatformOverview(now: Date = new Date()): Promise<PlatformOverview> {
  const [rows, outbox] = await Promise.all([adminMerchantSummaries(), adminOutboxHealth(50)]);
  const list = rows.map((row) => ({ ...row, inTrial: row.status === null && row.trialEndsAt > now }));
  const paying = list.filter((row) => row.status !== null && PAYING_STATUSES.has(row.status));
  return {
    totals: {
      merchants: list.length,
      inTrial: list.filter((row) => row.inTrial).length,
      trialEnded: list.filter((row) => row.status === null && !row.inTrial).length,
      paying: paying.length,
      suspended: list.filter((row) => row.suspendedAt !== null).length,
      mrr: Math.round(paying.reduce((sum, row) => sum + monthlyPrice(row.plan, row.interval), 0) * 100) / 100,
      customers: list.reduce((sum, row) => sum + row.customers, 0),
      visits30d: list.reduce((sum, row) => sum + row.visits30d, 0),
    },
    merchants: list,
    integrations: integrationStatus(),
    outbox: { failed: outbox.failed.map((event) => ({ ...event, retryable: !NOT_RETRYABLE.has(event.kind) })), overdue: outbox.overdue },
  };
}

type AdminActor = { userId: string };

async function audit(merchantId: string, actor: AdminActor, action: string, metadata: Record<string, unknown>) {
  await withMerchant(merchantId, (tx) =>
    tx.insert(auditLogs).values({ merchantId, actor: `admin:${actor.userId}`, action, target: `merchant:${merchantId}`, metadata }),
  );
}

// Fin d'essai choisie par l'administrateur (prolonger un commerce pilote, ou raccourcir).
export async function setMerchantTrialEnd(actor: AdminActor, merchantId: string, trialEndsAt: Date): Promise<{ trialEndsAt: Date }> {
  const updated = await withMerchant(merchantId, (tx) =>
    tx.update(merchants).set({ trialEndsAt }).where(eq(merchants.id, merchantId)).returning({ id: merchants.id }),
  );
  if (updated.length === 0) throw new ApiError(404, "MERCHANT_NOT_FOUND");
  await audit(merchantId, actor, "admin.trial", { trialEndsAt: trialEndsAt.toISOString() });
  return { trialEndsAt };
}

// Blocage d'un commerce (abus) : tableau de bord en lecture seule, relances arrêtées ; le comptoir
// et les cartes des clients continuent (règle 8).
export async function setMerchantSuspended(actor: AdminActor, merchantId: string, suspended: boolean): Promise<{ suspended: boolean }> {
  const updated = await withMerchant(merchantId, (tx) =>
    tx
      .update(merchants)
      .set({ suspendedAt: suspended ? sql`COALESCE(${merchants.suspendedAt}, now())` : null })
      .where(eq(merchants.id, merchantId))
      .returning({ id: merchants.id }),
  );
  if (updated.length === 0) throw new ApiError(404, "MERCHANT_NOT_FOUND");
  await audit(merchantId, actor, suspended ? "admin.suspend" : "admin.unsuspend", {});
  return { suspended };
}

// Nouvel essai d'un événement en échec (Wallet, campagne…), comme s'il venait d'être créé.
export async function retryOutboxEvent(actor: AdminActor, merchantId: string, eventId: number): Promise<{ retried: true }> {
  const retried = await withMerchant(merchantId, async (tx) => {
    const [event] = await tx.select({ kind: outboxEvents.kind }).from(outboxEvents).where(and(eq(outboxEvents.id, eventId), eq(outboxEvents.status, "failed")));
    if (!event) throw new ApiError(404, "EVENT_NOT_FOUND");
    if (NOT_RETRYABLE.has(event.kind)) {
      throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "id", message: validationKey("notRetryable") }] });
    }
    return tx
      .update(outboxEvents)
      .set({ status: "pending", attempts: 0, nextRunAt: sql`now()`, lastError: null })
      .where(eq(outboxEvents.id, eventId))
      .returning({ id: outboxEvents.id });
  });
  if (retried.length === 0) throw new ApiError(404, "EVENT_NOT_FOUND");
  await audit(merchantId, actor, "admin.outbox_retry", { eventId });
  return { retried: true };
}
