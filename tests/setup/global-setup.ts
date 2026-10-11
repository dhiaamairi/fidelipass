// Avant tous les tests : schéma vierge, migrations Drizzle (dont la RLS), rôle fidelipass_app.
// Les URLs viennent de vitest.config.mts.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { applyAppRole } from "../../lib/db/app-role";
import { requireEnv } from "../../lib/db/client";

export default async function setup(): Promise<void> {
  const adminUrl = requireEnv("DATABASE_URL_ADMIN");
  if (!new URL(adminUrl).pathname.endsWith("_test")) {
    throw new Error("La préparation des tests supprime le schéma : base _test obligatoire.");
  }
  const appPassword = decodeURIComponent(new URL(requireEnv("DATABASE_URL")).password);

  const sql = postgres(adminUrl, { max: 1, onnotice: () => {} });
  try {
    await sql`select 1`;
  } catch (error) {
    await sql.end();
    throw new Error(
      `Base de test injoignable (${new URL(adminUrl).host}). Lancez « docker compose up -d ». ` +
        `Détail : ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  try {
    await sql
      .unsafe("DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;")
      .simple();
    await migrate(drizzle(sql), { migrationsFolder: "drizzle" });
  } finally {
    await sql.end();
  }
  await applyAppRole(adminUrl, appPassword);
}
