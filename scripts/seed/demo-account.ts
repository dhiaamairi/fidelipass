// Identité du commerce de démonstration, partagée par le seed et par le serveur de connexion local
// (scripts/dev-auth.ts) : le patron de démo se connecte avec cet email et retrouve son commerce.
// Valeurs de développement ; une démo hébergée peut les remplacer par l'environnement (demoSettings).
import { z } from "zod";

export const DEMO = {
  slug: "barbier-demo",
  ownerEmail: "demo@fidelipass.test",
  ownerUserId: "0f1de11e-0000-4000-8000-000000000001", // identifiant fixe du compte patron de démo
  pairingCode: "DEMO2026",
  pins: { owner: "1234", staff: "5678" },
} as const;

// Démo hébergée (Supabase réel) : le patron de démo devient le compte Supabase de la personne qui
// essaie (DEMO_OWNER_USER_ID, l'« User UID » de Supabase), et le code d'appairage peut durer plus
// longtemps que les 10 minutes d'un vrai code (DEMO_PAIRING_MINUTES).
const blankAsMissing = (value: unknown) => (value === "" ? undefined : value);
const settingsSchema = z.object({
  DEMO_OWNER_USER_ID: z.preprocess(blankAsMissing, z.string().uuid().optional()),
  DEMO_OWNER_EMAIL: z.preprocess(blankAsMissing, z.string().email().optional()),
  DEMO_PAIRING_MINUTES: z.preprocess(blankAsMissing, z.coerce.number().int().min(1).max(7 * 24 * 60).optional()),
});

export type DemoSettings = { ownerUserId: string; ownerEmail: string; pairingMinutes: number };

export function demoSettings(env: Record<string, string | undefined> = process.env): DemoSettings {
  const parsed = settingsSchema.parse(env);
  return {
    ownerUserId: parsed.DEMO_OWNER_USER_ID ?? DEMO.ownerUserId,
    ownerEmail: parsed.DEMO_OWNER_EMAIL ?? DEMO.ownerEmail,
    pairingMinutes: parsed.DEMO_PAIRING_MINUTES ?? 10,
  };
}

// Données de démonstration (PIN connus) : jamais en production, sauf démo publique assumée
// (ALLOW_DEMO_SEED=1 sur un projet de démonstration).
export function demoSeedAllowed(env: Record<string, string | undefined> = process.env): boolean {
  const production = env.NODE_ENV === "production" || env.VERCEL_ENV === "production";
  return !production || env.ALLOW_DEMO_SEED === "1";
}
