// Journal structuré minimal (Sentry et journal par requête viendront à l'étape 9).
// CLAUDE.md règle 9 : jamais de téléphone ni de prénom. On ne journalise donc ni les corps de
// requête, ni le champ `detail` des erreurs PostgreSQL (qui contient les valeurs en conflit).
type LogContext = Record<string, string | number | boolean>;

export function logError(event: string, error: unknown, context: LogContext = {}): void {
  const err = error instanceof Error ? error : undefined;
  const pgCode = (error as { code?: unknown } | null)?.code;
  console.error(
    JSON.stringify({
      level: "error",
      event,
      ...context,
      error: err ? { name: err.name, message: err.message } : String(error),
      ...(typeof pgCode === "string" ? { pgCode } : {}),
      time: new Date().toISOString(),
    }),
  );
}

export function logInfo(event: string, context: LogContext = {}): void {
  console.info(JSON.stringify({ level: "info", event, ...context, time: new Date().toISOString() }));
}
