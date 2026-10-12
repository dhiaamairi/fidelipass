import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { defineConfig } from "drizzle-kit";

if (existsSync(".env.local")) loadEnvFile(".env.local");

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  // Connexion directe (pas le pooler), avec un rôle propriétaire du schéma : migrations uniquement.
  dbCredentials: { url: process.env.DATABASE_URL_DIRECT ?? "" },
  strict: true,
  verbose: true,
});
