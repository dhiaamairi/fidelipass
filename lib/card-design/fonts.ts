// Polices de la carte web. Apple Wallet et Google Wallet imposent la leur : ce choix ne change que
// la carte web (et son aperçu). Les fichiers sont servis par FidéliPass (components/card-fonts.ts),
// jamais chargés depuis Google : même rendu sur tous les téléphones, sans requête vers un tiers.
export const FONT_IDS = ["system", "modern", "rounded", "elegant", "classic", "poster", "handwritten", "typewriter", "script"] as const;
export type FontId = (typeof FONT_IDS)[number];

export const CARD_FONTS: Record<FontId, { label: string; hint: string }> = {
  system: { label: "Standard", hint: "La police du téléphone, sobre et très lisible" },
  modern: { label: "Moderne", hint: "Géométrique, pour une marque actuelle" },
  rounded: { label: "Arrondie", hint: "Douce et chaleureuse" },
  elegant: { label: "Élégante", hint: "À empattements, pour le luxe et la mode" },
  classic: { label: "Classique", hint: "Littéraire, pour les commerces de tradition" },
  poster: { label: "Affiche", hint: "Étroite et affirmée, comme une enseigne" },
  handwritten: { label: "Manuscrite", hint: "Écrite à la main, pour l'artisanat" },
  typewriter: { label: "Machine à écrire", hint: "Rétro, pour les ateliers et les caves" },
  script: { label: "Rétro", hint: "Cursive des années 50, pour les cafés et les glaciers" },
};
