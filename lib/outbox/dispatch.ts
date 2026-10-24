// Traitement de l'outbox (SPEC §7.2) : réservation SKIP LOCKED, handler, puis succès ou nouvel essai
// différé (10 s, 1 min, 5 min, 30 min, 2 h, 12 h) ; au 8e échec, status failed.
import { claimOutboxEvents, completeOutboxEvent, failOutboxEvent, type ClaimedOutboxEvent } from "@/lib/db/admin";
import { logError } from "@/lib/log";
import { reportError, reportMessage } from "@/lib/monitoring";
import { maskPersonalData, safeErrorDetails } from "@/lib/privacy/redact";
import { PermanentOutboxError } from "./errors";
import { outboxHandlers, type OutboxHandlerContext, type OutboxHandlers } from "./handlers";
import { isOutboxKind } from "./payloads";

export const MAX_OUTBOX_ATTEMPTS = 8;
export const OUTBOX_BACKOFF_SECONDS = [10, 60, 300, 1800, 7200, 43200] as const;
const CONCURRENCY = 5;
// Contenus avec données personnelles (téléphone, email) : vidés une fois l'événement terminé.
const SCRUBBED_KINDS = new Set(["sms.send", "email.send"]);

export type DispatchReport = { claimed: number; done: number; retried: number; failed: number };

// null = plus de nouvel essai.
export function retryDelaySeconds(attempts: number): number | null {
  if (attempts >= MAX_OUTBOX_ATTEMPTS) return null;
  const index = Math.min(Math.max(attempts, 1) - 1, OUTBOX_BACKOFF_SECONDS.length - 1);
  return OUTBOX_BACKOFF_SECONDS[index] ?? null;
}

// Message stocké dans last_error : court, sans paramètres SQL, numéro de téléphone ni email.
export function describeError(error: unknown): string {
  if (typeof error === "string") return maskPersonalData(error).slice(0, 500);
  const details = safeErrorDetails(error);
  return `${details.name}: ${details.message}`.slice(0, 500);
}

async function runHandler(handlers: OutboxHandlers, event: ClaimedOutboxEvent): Promise<void> {
  if (!isOutboxKind(event.kind)) throw new PermanentOutboxError(`type d'événement inconnu : ${event.kind}`);
  // Le registre associe à chaque type son schéma et son handler ; la paire est cohérente par construction.
  const handler = handlers[event.kind] as unknown as {
    schema: { safeParse: (value: unknown) => { success: true; data: unknown } | { success: false } };
    run: (payload: unknown, ctx: OutboxHandlerContext) => Promise<void>;
  };
  const parsed = handler.schema.safeParse(event.payload);
  if (!parsed.success) throw new PermanentOutboxError(`contenu invalide pour ${event.kind}`);
  await handler.run(parsed.data, { merchantId: event.merchantId, eventId: event.id });
}

async function processEvent(handlers: OutboxHandlers, event: ClaimedOutboxEvent, report: DispatchReport): Promise<void> {
  const scrubPayload = SCRUBBED_KINDS.has(event.kind);
  try {
    await runHandler(handlers, event);
    await completeOutboxEvent(event.id, { scrubPayload });
    report.done++;
  } catch (error) {
    const retryInSeconds = error instanceof PermanentOutboxError ? null : retryDelaySeconds(event.attempts);
    const context = { eventId: event.id, kind: event.kind, merchantId: event.merchantId, attempts: event.attempts };
    try {
      await failOutboxEvent(event.id, { retryInSeconds, error: describeError(error), scrubPayload });
    } catch (updateError) {
      // L'événement garde son bail de 2 minutes : il sera repris au prochain passage.
      logError("outbox_update_failed", updateError, context);
    }
    if (retryInSeconds === null) {
      report.failed++;
      logError("outbox_failed", describeError(error), context);
      reportError(error, "outbox_failed", { kind: event.kind, merchantId: event.merchantId, eventId: event.id });
    } else {
      report.retried++;
    }
  }
}

export async function dispatchOutbox(limit = 50, handlers: OutboxHandlers = outboxHandlers): Promise<DispatchReport> {
  const { events, abandoned } = await claimOutboxEvents(limit, MAX_OUTBOX_ATTEMPTS);
  // Interrompus à chaque essai (jamais passés par processEvent) : comptés et signalés comme échecs.
  if (abandoned > 0) reportMessage("outbox_abandoned", {}, { count: abandoned });
  const report: DispatchReport = { claimed: events.length, done: 0, retried: 0, failed: abandoned };
  const queue = [...events];
  const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
    for (let event = queue.shift(); event; event = queue.shift()) await processEvent(handlers, event, report);
  });
  await Promise.all(workers);
  return report;
}

// Appelé via after() juste après une réponse : ne lève JAMAIS d'exception.
export async function dispatchOutboxSoon(): Promise<void> {
  try {
    await dispatchOutbox(20);
  } catch (error) {
    logError("outbox_dispatch_soon_failed", error);
  }
}
