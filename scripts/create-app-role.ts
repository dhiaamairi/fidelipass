// Usage : npm run db:app-role   (après npm run db:migrate)
// Connexion administrateur : DATABASE_URL_DIRECT. Mot de passe du rôle : celui de DATABASE_URL.
import { requireEnv } from "@/lib/db/client";
import { applyAppRole } from "@/lib/db/app-role";

async function main(): Promise<void> {
  const appPassword = decodeURIComponent(new URL(requireEnv("DATABASE_URL")).password);
  await applyAppRole(requireEnv("DATABASE_URL_DIRECT"), appPassword);
  console.log("Rôle fidelipass_app créé ou mis à jour.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
