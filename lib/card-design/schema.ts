// Design d'une carte (programs.design) : couleurs, tampons, bannière, logo, textes. Même modèle
// pour la carte web, l'aperçu du tableau de bord, Apple Wallet et Google Wallet.
// - `cardDesignSchema` : validation stricte d'un design envoyé par le patron (API) ;
// - `parseCardDesign` : lecture tolérante d'un design stocké (ancien format v1 compris), qui ne
//   casse jamais l'affichage d'une carte : chaque valeur invalide reprend sa valeur par défaut.
import { z } from "zod";
import { STAMP_ICON_IDS } from "./icons";
import { BANNER_LIBRARY_IDS, STAMP_ART_VALUES } from "./library";
import { SHAPE_IDS } from "./shapes";

const HEX = /^#[0-9a-fA-F]{6}$/;
const hex = z.string().regex(HEX, "Couleur #RRGGBB attendue");

export const EMPTY_STYLES = ["outline", "faded", "solid"] as const;
export const FIELD_KINDS = ["firstName", "reward", "remaining", "rewardsAvailable", "none"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

export const FIELD_LABELS: Record<FieldKind, string> = {
  firstName: "Prénom",
  reward: "Récompense",
  remaining: "Avant la récompense",
  rewardsAvailable: "Récompenses",
  none: "",
};

// Icône d'un tampon : tracé de la bibliothèque, tampon illustré (« art:sushi »), logo du commerce ou rien.
const stampIcon = z.union([z.enum(STAMP_ICON_IDS), z.enum(STAMP_ART_VALUES), z.literal("logo"), z.literal("none")]);
const rewardIcon = z.union([z.enum(STAMP_ICON_IDS), z.enum(STAMP_ART_VALUES), z.literal("none")]);
const field = z.object({ kind: z.enum(FIELD_KINDS), label: z.string().trim().max(24) });

const bannerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("color"), color: hex }),
  z.object({ kind: z.literal("gradient"), from: hex, to: hex }),
  // `dim` : voile sombre posé sur la photo pour que les tampons restent lisibles.
  z.object({ kind: z.literal("library"), id: z.enum(BANNER_LIBRARY_IDS), dim: z.number().min(0).max(0.8) }),
  z.object({ kind: z.literal("image"), mediaId: z.uuid(), dim: z.number().min(0).max(0.8) }),
]);

export const cardDesignSchema = z.object({
  version: z.literal(2),
  template: z.string().max(40).nullable(), // modèle de départ, pour information
  colors: z.object({ background: hex, text: hex, label: hex }),
  stamp: z.object({
    shape: z.enum(SHAPE_IDS),
    icon: stampIcon, // « logo » : le logo du commerce dans chaque tampon
    fill: hex,
    iconColor: hex,
    border: hex.nullable(),
    empty: z.enum(EMPTY_STYLES),
    emptyColor: hex,
    emptyIcon: z.boolean(), // icône visible, en transparence, sur les cases encore vides
    rewardIcon, // dernière case : icône de la récompense (« none » : comme les autres)
  }),
  banner: bannerSchema,
  logo: z.object({ mediaId: z.uuid().nullable(), showName: z.boolean() }),
  balanceLabel: z.string().trim().max(16), // vide : « TAMPONS » ou « POINTS »
  fields: z.tuple([field, field]),
  rulesText: z.string().trim().max(500).nullable(),
});

export type CardDesign = z.infer<typeof cardDesignSchema>;
export type BannerDesign = CardDesign["banner"];
export type StampIconValue = CardDesign["stamp"]["icon"];
export type RewardIconValue = CardDesign["stamp"]["rewardIcon"];

export const DEFAULT_DESIGN: CardDesign = {
  version: 2,
  template: "classique",
  colors: { background: "#1F3A5F", text: "#FFFFFF", label: "#C8D6E5" },
  stamp: {
    shape: "circle",
    icon: "check",
    fill: "#FFFFFF",
    iconColor: "#1F3A5F",
    border: null,
    empty: "outline",
    emptyColor: "#FFFFFF",
    emptyIcon: false,
    rewardIcon: "gift",
  },
  banner: { kind: "gradient", from: "#1F3A5F", to: "#2F5C93" },
  logo: { mediaId: null, showName: true },
  balanceLabel: "",
  fields: [
    { kind: "firstName", label: "Prénom" },
    { kind: "reward", label: "Récompense" },
  ],
  rulesText: null,
};

// Lecture tolérante : partie par partie, la valeur par défaut remplace ce qui est invalide.
const tolerant = z.object({
  template: cardDesignSchema.shape.template.catch(DEFAULT_DESIGN.template),
  colors: z
    .object({
      background: hex.catch(DEFAULT_DESIGN.colors.background),
      text: hex.catch(DEFAULT_DESIGN.colors.text),
      label: hex.catch(DEFAULT_DESIGN.colors.label),
    })
    .catch(DEFAULT_DESIGN.colors),
  stamp: z
    .object({
      shape: z.enum(SHAPE_IDS).catch(DEFAULT_DESIGN.stamp.shape),
      icon: stampIcon.catch(DEFAULT_DESIGN.stamp.icon),
      fill: hex.catch(DEFAULT_DESIGN.stamp.fill),
      iconColor: hex.catch(DEFAULT_DESIGN.stamp.iconColor),
      border: hex.nullable().catch(null),
      empty: z.enum(EMPTY_STYLES).catch(DEFAULT_DESIGN.stamp.empty),
      emptyColor: hex.catch(DEFAULT_DESIGN.stamp.emptyColor),
      emptyIcon: z.boolean().catch(false),
      rewardIcon: rewardIcon.catch(DEFAULT_DESIGN.stamp.rewardIcon),
    })
    .catch(DEFAULT_DESIGN.stamp),
  banner: bannerSchema.catch(DEFAULT_DESIGN.banner),
  logo: z
    .object({ mediaId: z.uuid().nullable().catch(null), showName: z.boolean().catch(true) })
    .catch(DEFAULT_DESIGN.logo),
  balanceLabel: z.string().trim().max(16).catch(""),
  fields: z.tuple([field, field]).catch(DEFAULT_DESIGN.fields),
  rulesText: z.string().trim().max(500).nullable().catch(null),
});

const legacy = z.object({
  bg: hex.optional().catch(undefined),
  fg: hex.optional().catch(undefined),
  label: hex.optional().catch(undefined),
  rulesText: z.string().max(500).optional().catch(undefined),
});

// Ancien format (étape 8) : { bg, fg, label, rulesText } → couleurs reprises partout.
function fromLegacy(raw: unknown): CardDesign {
  const old = legacy.parse(raw ?? {});
  const background = old.bg ?? DEFAULT_DESIGN.colors.background;
  const text = old.fg ?? DEFAULT_DESIGN.colors.text;
  return {
    ...DEFAULT_DESIGN,
    template: null,
    colors: { background, text, label: old.label ?? DEFAULT_DESIGN.colors.label },
    stamp: { ...DEFAULT_DESIGN.stamp, fill: text, iconColor: background, emptyColor: text },
    banner: { kind: "color", color: background },
    rulesText: old.rulesText ?? null,
  };
}

// Programme jamais personnalisé (`{}`, valeur par défaut de la colonne) : design FidéliPass complet.
export function parseCardDesign(raw: unknown): CardDesign {
  if (!raw || typeof raw !== "object" || Object.keys(raw).length === 0) return structuredClone(DEFAULT_DESIGN);
  if ((raw as { version?: unknown }).version !== 2) return fromLegacy(raw);
  return { version: 2, ...tolerant.parse(raw) };
}

// Images utilisées par un design (à vérifier : elles doivent appartenir au commerce).
export function designMediaIds(design: CardDesign): { banner: string | null; logo: string | null } {
  return { banner: design.banner.kind === "image" ? design.banner.mediaId : null, logo: design.logo.mediaId };
}

// Empreinte courte et stable d'un design : version des images publiées (Google les met en cache).
export function designHash(design: CardDesign): string {
  const text = JSON.stringify(design);
  let hash = 0x811c9dc5; // FNV-1a 32 bits
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
