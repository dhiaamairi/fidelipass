// Limites de débit à fenêtre fixe dans la table rate_limits (SPEC §12).
// Exécutées hors de la transaction métier : un essai refusé doit compter même si la suite échoue.
import { sql } from "drizzle-orm";
import { ApiError } from "@/lib/api/errors";
import { sha256Hex } from "@/lib/auth/hashing";
import { appDb } from "@/lib/db/client";

export type RateLimitRule = { key: string; limit: number; windowSeconds: number };

// Le téléphone et l'IP ne sont jamais écrits en clair dans les clés (CLAUDE.md règle 9).
export const rateLimitKeys = {
  device: (deviceId: string) => `device:${deviceId}`,
  ip: (scope: string, ip: string) => `${scope}:ip:${sha256Hex(ip)}`,
  phone: (scope: string, e164: string) => `${scope}:phone:${sha256Hex(e164)}`,
  merchant: (scope: string, merchantId: string) => `${scope}:merchant:${merchantId}`, // identifiant technique, pas une donnée personnelle
};

export async function consumeRateLimit(rule: RateLimitRule): Promise<{ allowed: boolean; retryAfter: number }> {
  const rows = await appDb().execute<{ count: number; retry_after: number }>(sql`
    INSERT INTO rate_limits (key, window_start, count)
    VALUES (
      ${rule.key},
      to_timestamp(floor(extract(epoch FROM now()) / ${rule.windowSeconds}) * ${rule.windowSeconds}),
      1
    )
    ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
    RETURNING count,
      GREATEST(1, ceil(extract(epoch FROM rate_limits.window_start + make_interval(secs => ${rule.windowSeconds}) - now())))::int AS retry_after`);
  const row = rows[0];
  if (!row) throw new Error("rate_limits : aucune ligne renvoyée");
  return { allowed: row.count <= rule.limit, retryAfter: row.retry_after };
}

export async function assertRateLimit(rule: RateLimitRule): Promise<void> {
  const { allowed, retryAfter } = await consumeRateLimit(rule);
  if (!allowed) throw new ApiError(429, "RATE_LIMITED", { retryAfter });
}
