import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Modèle de la carte Apple, lu à l'exécution par passkit-generator : à embarquer dans les
  // fonctions qui génèrent un .pkpass (le traçage automatique ne suit pas un chemin dynamique).
  outputFileTracingIncludes: {
    "/api/wallet/apple/**": ["./wallet-models/**/*"],
    "/api/v1/public/cards/**": ["./wallet-models/**/*"],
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
