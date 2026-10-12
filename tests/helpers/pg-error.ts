// Drizzle enveloppe les erreurs PostgreSQL : on remonte la chaîne `cause` pour lire le code SQLSTATE.
export function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

export async function catchPgError(run: () => Promise<unknown>): Promise<string | undefined> {
  try {
    await run();
  } catch (error) {
    return pgErrorCode(error) ?? "NO_SQLSTATE";
  }
  return undefined;
}

export const PG = {
  insufficientPrivilege: "42501", // droit refusé (GRANT/REVOKE) ou politique RLS violée
} as const;
