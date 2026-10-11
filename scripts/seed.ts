// Usage : npm run db:seed   (après db:migrate et db:app-role). Réservé au développement local.
import { closeAdminDb } from "@/lib/db/admin";
import { closeAppDb } from "@/lib/db/client";
import { DEMO, seedDemo } from "./seed/demo";

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Le seed de démonstration est interdit en production (PIN connus).");
  }
  const result = await seedDemo();
  console.log(result.created ? "Commerce « Barbier Démo » créé." : "Commerce « Barbier Démo » déjà présent.");
  console.log(`Slug : ${DEMO.slug} · PIN patron : ${DEMO.pins.owner} · PIN employé : ${DEMO.pins.staff}`);
  console.log(
    `Code d'appairage : ${DEMO.pairingCode} (valable jusqu'à ${result.pairingCodeExpiresAt.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris" })}, relancer le seed pour le renouveler)`,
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
