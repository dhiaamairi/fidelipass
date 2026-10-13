// Identité du commerce de démonstration, partagée par le seed et par le serveur de connexion local
// (scripts/dev-auth.ts) : le patron de démo se connecte avec cet email et retrouve son commerce.
// Valeurs de développement uniquement (le seed est refusé en production).
export const DEMO = {
  slug: "barbier-demo",
  ownerEmail: "demo@fidelipass.test",
  ownerUserId: "0f1de11e-0000-4000-8000-000000000001", // identifiant fixe du compte patron de démo
  pairingCode: "DEMO2026",
  pins: { owner: "1234", staff: "5678" },
} as const;
