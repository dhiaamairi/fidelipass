import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
