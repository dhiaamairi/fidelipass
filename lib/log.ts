// Journal structuré JSON. CLAUDE.md règle 9 : jamais de téléphone ni de prénom. On ne journalise
// ni les corps de requête, ni les paramètres SQL, ni le `detail` des erreurs PostgreSQL.
import { safeErrorDetails } from "@/lib/privacy/redact";

type LogContext = Record<string, string | number | boolean | null>;

export function logError(event: string, error: unknown, context: LogContext = {}): void {
  console.error(JSON.stringify({ level: "error", event, ...context, error: safeErrorDetails(error), time: new Date().toISOString() }));
}

export function logInfo(event: string, context: LogContext = {}): void {
  console.info(JSON.stringify({ level: "info", event, ...context, time: new Date().toISOString() }));
}
