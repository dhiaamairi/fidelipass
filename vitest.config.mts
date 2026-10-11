import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Base de test (docker-compose.yml). TEST_DATABASE_URL permet d'en viser une autre, à condition
// que son nom finisse par _test : la préparation des tests SUPPRIME son schéma.
const adminUrl = process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5433/fidelipass_test";
if (!new URL(adminUrl).pathname.endsWith("_test")) {
  throw new Error(`Base de test refusée (${new URL(adminUrl).pathname}) : son nom doit finir par _test.`);
}
const appUrl = new URL(adminUrl);
appUrl.username = "fidelipass_app";
appUrl.password = "fidelipass_app_test_only"; // rôle applicatif de la base de test locale uniquement

const testEnv = {
  DATABASE_URL: appUrl.toString(),
  DATABASE_URL_ADMIN: adminUrl,
  DATABASE_URL_DIRECT: adminUrl,
  CUSTOMER_COOKIE_SECRET: "secret-de-test-uniquement-0123456789abcdef", // jamais utilisé hors des tests
  CRON_SECRET: "",
  TURNSTILE_SECRET_KEY: "",
  SMS_PROVIDER_API_KEY: "",
};
// Écrase toute vraie connexion présente dans le shell : les tests ne visent que la base _test.
// Visible par globalSetup (processus principal) et hérité par les workers.
Object.assign(process.env, testEnv);

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: testEnv,
    globalSetup: ["tests/setup/global-setup.ts"],
    // Une seule base de test partagée : les fichiers s'exécutent l'un après l'autre.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
