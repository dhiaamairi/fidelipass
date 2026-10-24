import type { NextConfig } from "next";

// En-têtes de sécurité de toutes les réponses. Aucune page n'est faite pour être affichée dans le
// cadre d'un autre site : frame-ancestors 'none' empêche de faire cliquer le patron ou l'employé à
// son insu (tampon, suppression de client) depuis une page piégée. Pas de CSP de scripts : Next.js
// insère des scripts en ligne (il faudrait des nonces, donc tout rendre dynamique).
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" }, // anciens navigateurs
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Caméra : lecture des QR au comptoir, sur le site lui-même uniquement.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [{ source: "/(.*)", headers: SECURITY_HEADERS }];
  },
  // Fichiers lus à l'exécution, à embarquer dans les fonctions qui en ont besoin (le traçage
  // automatique ne suit pas un chemin dynamique, et public/ n'est servi que par le CDN) :
  // modèle de la carte Apple (passkit-generator) et images de la bibliothèque de design, dessinées
  // dans le bandeau Apple et la bannière Google (lib/card-design/png.ts).
  outputFileTracingIncludes: {
    "/api/wallet/apple/**": ["./wallet-models/**/*", "./public/card-library/**/*"],
    "/api/v1/public/cards/**": ["./wallet-models/**/*", "./public/card-library/**/*"],
    "/api/v1/public/merchants/*/wallet/*": ["./public/card-library/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
