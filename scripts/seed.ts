// Usage : npm run db:seed   (après db:migrate et db:app-role). Réservé au développement local et aux
// démos hébergées assumées (ALLOW_DEMO_SEED=1, réglages DEMO_* : scripts/seed/demo-account.ts).
import { closeAdminDb } from "@/lib/db/admin";
import { closeAppDb } from "@/lib/db/client";
import { DEMO, seedDemo } from "./seed/demo";
import { demoSeedAllowed, demoSettings } from "./seed/demo-account";

async function main(): Promise<void> {
  if (!demoSeedAllowed()) {
    throw new Error("Le seed de démonstration est interdit en production (PIN connus). Démo publique assumée : ALLOW_DEMO_SEED=1.");
  }
  const settings = demoSettings();
  const result = await seedDemo(settings);
  console.log(result.created ? "Commerce « Barbier Démo » créé." : "Commerce « Barbier Démo » déjà présent.");
  console.log(`Slug : ${DEMO.slug} · PIN patron : ${DEMO.pins.owner} · PIN employé : ${DEMO.pins.staff}`);
  console.log(
    `Code d'appairage : ${DEMO.pairingCode} (valable jusqu'au ${result.pairingCodeExpiresAt.toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}, relancer le seed pour le renouveler)`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeAppDb();
    await closeAdminDb();
  });
