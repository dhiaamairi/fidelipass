// Connexion applicative (rôle fidelipass_app, NOBYPASSRLS) : la RLS s'applique toujours.
// Le code métier ne l'utilise jamais directement : il passe par withMerchant (lib/db/tenant.ts).
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
type Connection = { sql: Sql; db: Db };

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variable d'environnement manquante : ${name}`);
  return value;
}

export function createConnection(url: string): Connection {
  const sql = postgres(url, {
    prepare: false, // le pooler Supabase en mode transaction ne gère pas les requêtes préparées
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: () => {},
  });
  return { sql, db: drizzle(sql, { schema }) };
}

// Une seule connexion par processus, y compris après un rechargement à chaud de `next dev`.
const cache = globalThis as unknown as { fidelipassAppConnection?: Connection };

export function appDb(): Db {
  cache.fidelipassAppConnection ??= createConnection(requireEnv("DATABASE_URL"));
  return cache.fidelipassAppConnection.db;
}

export async function closeAppDb(): Promise<void> {
  await cache.fidelipassAppConnection?.sql.end();
  cache.fidelipassAppConnection = undefined;
}
