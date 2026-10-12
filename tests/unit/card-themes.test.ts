// Assistant de l'éditeur : catalogue des métiers, thèmes pro calculés depuis la couleur de marque,
// outils de couleur, couleur dominante d'un logo.
import { describe, expect, it } from "vitest";
import { contrastRatio, deepen, ensureContrast, mix, readableOn } from "@/lib/card-design/color";
import { FIDELIPASS_ICONS } from "@/lib/card-design/icons-extra";
import { STAMP_ICONS } from "@/lib/card-design/icons";
import { isArt } from "@/lib/card-design/library";
import { ICON_STROKE, stripTree, svgToString } from "@/lib/card-design/render";
import { cardDesignSchema, DEFAULT_DESIGN, parseCardDesign } from "@/lib/card-design/schema";
import { findSpecialty, SECTORS } from "@/lib/card-design/sectors";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { applyTheme, proThemes } from "@/lib/card-design/themes";
import { dominantColor } from "@/lib/client/card-editor";

const assets = { art: (id: string, variant: string) => `/art/${id}-${variant}.png`, logo: null };

describe("outils de couleur", () => {
  it("mélange, texte lisible, contraste garanti", () => {
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(readableOn("#FFD54F")).toBe("#111111");
    expect(readableOn("#1F3A5F")).toBe("#FFFFFF");
    for (const [color, background] of [
      ["#FFEB3B", "#FFFFFF"],
      ["#1F3A5F", "#000000"],
      ["#9E9E9E", "#A0A0A0"],
    ] as const) {
      expect(contrastRatio(ensureContrast(color, background, 4.5), background)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio("#FFFFFF", deepen("#FFD54F"))).toBeGreaterThanOrEqual(7);
    expect(deepen("#0F2747")).toBe("#0F2747"); // déjà assez profond : inchangé
  });
});

describe("catalogue des métiers", () => {
  const specialties = SECTORS.flatMap((s) => s.specialties);
  const templateIds = new Set(CARD_TEMPLATES.map((t) => t.id));

  it("10 domaines, plus de 50 spécialités aux identifiants uniques", () => {
    expect(SECTORS.length).toBeGreaterThanOrEqual(10);
    expect(specialties.length).toBeGreaterThanOrEqual(50);
    expect(new Set(specialties.map((s) => s.id)).size).toBe(specialties.length);
  });

  it("chaque spécialité cite des icônes, illustrations et modèles qui existent", () => {
    for (const s of specialties) {
      for (const icon of s.icons) expect(Object.hasOwn(STAMP_ICONS, icon), `${s.id} : ${icon}`).toBe(true);
      for (const art of s.art) expect(isArt(art), `${s.id} : ${art}`).toBe(true);
      expect(s.templates.length, s.id).toBeGreaterThan(0);
      for (const t of s.templates) expect(templateIds.has(t), `${s.id} : modèle ${t}`).toBe(true);
    }
    expect(findSpecialty("dentiste")?.sector.id).toBe("sante");
    expect(findSpecialty("inconnu")).toBeNull();
  });

  it("icônes dessinées pour FidéliPass : dans la bibliothèque, tracées dans la grille 24 × 24", () => {
    const inGrid = (n: number) => n >= 0 && n <= 24;
    for (const [id, icon] of Object.entries(FIDELIPASS_ICONS)) {
      expect(STAMP_ICONS[id as keyof typeof STAMP_ICONS], id).toBe(icon);
      for (const [tag, attrs] of icon.nodes) {
        const values = attrs as Record<string, string>;
        if (tag === "path") {
          // Point de départ absolu (les déplacements suivants sont relatifs ou absolus).
          const start = /^M\s*(-?[\d.]+)[\s,]*(-?[\d.]+)/.exec(values.d ?? "");
          expect(start && inGrid(Number(start[1])) && inGrid(Number(start[2])), `${id} : ${values.d}`).toBe(true);
        } else {
          for (const [key, value] of Object.entries(values)) expect(inGrid(Number(value)), `${id} ${tag}.${key}`).toBe(true);
        }
      }
    }
  });
});

describe("épaisseur du trait des icônes", () => {
  it("fin, normal ou épais ; un ancien design reste en normal", () => {
    const tree = (iconWeight: "thin" | "regular" | "bold") =>
      svgToString(stripTree({ ...DEFAULT_DESIGN, stamp: { ...DEFAULT_DESIGN.stamp, icon: "tooth", iconWeight } }, { type: "stamps", balance: 1, goal: 2 }, assets));
    expect(tree("thin")).toContain(`stroke-width="${ICON_STROKE.thin}"`);
    expect(tree("bold")).toContain(`stroke-width="${ICON_STROKE.bold}"`);
    const old = Object.fromEntries(Object.entries(DEFAULT_DESIGN.stamp).filter(([key]) => key !== "iconWeight"));
    expect(parseCardDesign({ ...DEFAULT_DESIGN, stamp: old, profile: undefined }).stamp.iconWeight).toBe("regular");
    expect(parseCardDesign({ ...DEFAULT_DESIGN, profile: "n'importe quoi" }).profile).toBeNull();
  });
});

describe("thèmes pro générés depuis la marque", () => {
  const brands = ["#FFD54F", "#E53935", "#0F2747", "#9E9E9E", "#FFFFFF", "#000000", "#00BFA5", "#FF80AB"];
  const samples = ["pizzeria", "dentiste", "barbier", "garage", "bio", "cinema"].map((id) => findSpecialty(id)?.specialty ?? null);

  it("quelle que soit la couleur de la marque : designs valides et lisibles", () => {
    for (const color of brands) {
      for (const specialty of [...samples, null]) {
        for (const theme of proThemes({ specialty, color, style: null })) {
          const label = `${theme.id} ${color} ${specialty?.id ?? "aucune"}`;
          expect(cardDesignSchema.safeParse(theme.design).success, label).toBe(true);
          const { colors, stamp } = theme.design;
          expect(contrastRatio(colors.text, colors.background), `${label} texte`).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(colors.label, colors.background), `${label} libellés`).toBeGreaterThanOrEqual(3);
          if (!isArt(stamp.icon)) expect(contrastRatio(stamp.iconColor, stamp.fill), `${label} icône`).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("l'icône et la forme du métier ; la photo du métier quand elle existe ; le style choisi en premier", () => {
    const pizzeria = findSpecialty("pizzeria")?.specialty ?? null;
    const themes = proThemes({ specialty: pizzeria, color: "#B71C1C", style: null });
    expect(themes.find((t) => t.id === "signature")?.design.stamp.icon).toBe("pizza");
    expect(themes.find((t) => t.id === "vitrine")?.design.banner).toEqual({ kind: "library", id: "pizzeria", dim: 0.35 });
    expect(proThemes({ specialty: findSpecialty("pharmacie")?.specialty ?? null, color: "#0E7C3A", style: null }).some((t) => t.id === "vitrine")).toBe(false);
    expect(proThemes({ specialty: pizzeria, color: "#B71C1C", style: "luxe" })[0]?.styles).toContain("luxe");
    expect(proThemes({ specialty: pizzeria, color: "#B71C1C", style: "nature" })[0]?.styles).toContain("nature");
  });

  it("appliquer un thème garde la photo, le logo et les textes, et retient le profil", () => {
    const mine = {
      ...DEFAULT_DESIGN,
      banner: { kind: "image" as const, mediaId: "11111111-1111-4111-8111-111111111111", dim: 0.4 },
      logo: { mediaId: "22222222-2222-4222-8222-222222222222", showName: false },
      balanceLabel: "COUPES",
    };
    const theme = proThemes({ specialty: null, color: "#0F2747", style: "sober" })[0]!;
    const profile = { sector: "beaute", specialty: "barbier", color: "#0F2747", style: "sober" as const };
    const result = applyTheme(mine, theme, profile);
    expect(result.banner).toEqual(mine.banner);
    expect(result.logo).toEqual(mine.logo);
    expect(result.balanceLabel).toBe("COUPES");
    expect(result.colors).toEqual(theme.design.colors);
    expect(result.profile).toEqual(profile);
    expect(cardDesignSchema.safeParse(result).success).toBe(true);
  });
});

describe("couleur dominante d'un logo", () => {
  const pixels = (...colors: [number, number, number, number, number][]) => colors.flatMap(([r, g, b, a, n]) => Array.from({ length: n }, () => [r, g, b, a]).flat());

  it("la teinte la plus présente, sans le blanc, le noir, le gris ni le transparent", () => {
    expect(dominantColor(pixels([255, 255, 255, 255, 500], [0, 0, 0, 255, 300], [200, 30, 40, 255, 120], [30, 60, 200, 255, 40], [10, 200, 10, 0, 900]))).toBe("#C81E28");
    expect(dominantColor(pixels([128, 128, 128, 255, 100], [255, 255, 255, 255, 10]))).toBeNull();
  });
});
