import { readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

// Exécute scripts/create-app-role.sql avec une connexion administrateur.
// Le mot de passe passe par un paramètre lié (jamais concaténé dans le SQL, jamais écrit dans un fichier).
export async function applyAppRole(adminUrl: string, appPassword: string): Promise<void> {
  const ddl = readFileSync(join(process.cwd(), "scripts", "create-app-role.sql"), "utf8");
  const sql = postgres(adminUrl, { max: 1, onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      await tx`select set_config('fidelipass.app_password', ${appPassword}, true)`;
      await tx.unsafe(ddl).simple();
    });
  } finally {
    await sql.end();
  }
}
