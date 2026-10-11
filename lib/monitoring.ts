// Sentry côté serveur : erreurs 500, événements outbox abandonnés, écarts de solde.
// Rien de personnel ne part : pas de corps, cookies, en-têtes ni paramètres de requête, et
// téléphones/emails masqués dans tous les textes (filtre `scrubEvent` posé à l'initialisation).
import * as Sentry from "@sentry/nextjs";
import type { ErrorEvent } from "@sentry/nextjs";
import { maskPersonalData, safeErrorDetails } from "@/lib/privacy/redact";

type Tags = Record<string, string | number>;

export function reportError(error: unknown, event: string, tags: Tags = {}): void {
  const details = safeErrorDetails(error);
  const safe = new Error(details.message);
  safe.name = details.name;
  Sentry.captureException(safe, { tags: { event, ...tags, ...(details.pgCode ? { pgCode: details.pgCode } : {}) } });
}

export function reportMessage(message: string, tags: Tags = {}, extra: Record<string, number> = {}): void {
  Sentry.captureMessage(maskPersonalData(message), { level: "error", tags, extra });
}

// Dernier filet : appliqué par Sentry à chaque événement avant l'envoi.
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    event.request = { method: event.request.method, url: event.request.url?.split("?")[0] };
  }
  delete event.user;
  if (event.message) event.message = maskPersonalData(event.message);
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = maskPersonalData(exception.value);
  }
  for (const breadcrumb of event.breadcrumbs ?? []) {
    if (breadcrumb.message) breadcrumb.message = maskPersonalData(breadcrumb.message);
    delete breadcrumb.data;
  }
  return event;
}

export function initSentry(): void {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn || Sentry.isInitialized()) return;
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    // Sentry 11 collecte TOUT par défaut (cookies, en-têtes, paramètres d'URL, corps de requête) :
    // un téléphone saisi à l'inscription partirait chez Sentry. Chaque catégorie est coupée.
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    tracesSampleRate: 0, // erreurs seulement
    beforeSend: scrubEvent,
  });
}
