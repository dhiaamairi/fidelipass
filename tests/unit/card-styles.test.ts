// Styles et personnalisation des cartes : formes silhouettes, effets des tampons, dégradés radial
// et à trois couleurs, décors détourés du bandeau, liseré et finition de la carte web, nouveaux
// modèles. Les cartes déjà créées gardent leur rendu (valeurs par défaut).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bannerBackground, gradientCss, stripDecor } from "@/lib/card-design/banner";
import { STAMP_ICONS } from "@/lib/card-design/icons";
import { BANNER_DECOR_IDS, BANNER_DECORS, bannerDecorPath, isArt, STAMP_ART } from "@/lib/card-design/library";
import { PATTERN_IDS } from "@/lib/card-design/patterns";
import { stampNode, stripTree, svgToString, type RenderAssets, type SvgNode } from "@/lib/card-design/render";
import { cardDesignSchema, DEFAULT_DESIGN, parseCardDesign, STAMP_EFFECTS, type CardDesign } from "@/lib/card-design/schema";
import { findSpecialty, SECTORS } from "@/lib/card-design/sectors";
import { SHAPE_IDS, STAMP_SHAPES } from "@/lib/card-design/shapes";
import { applyTemplate, CARD_TEMPLATES } from "@/lib/card-design/templates";
import { proThemes } from "@/lib/card-design/themes";
import { imageInfo } from "@/lib/media/image-info";

const assets: RenderAssets = { art: (id, variant) => `/art/${id}-${variant}.png`, logo: null };
const withStamp = (changes: Partial<CardDesign["stamp"]>): CardDesign => ({ ...DEFAULT_DESIGN, stamp: { ...DEFAULT_DESIGN.stamp, ...changes } });
const filled = (design: CardDesign) => stampNode(design, { x: 0, y: 0, size: 100, filled: true, reward: false }, assets);
const empty = (design: CardDesign) => stampNode(design, { x: 0, y: 0, size: 100, filled: false, reward: false }, assets);
const paths = (node: SvgNode) => (node.children ?? []).filter((child) => child.tag === "path");

describe("designs déjà enregistrés", () => {
  it("sans les nouvelles options : même rendu, valeurs par défaut", () => {
    const stored = JSON.parse(JSON.stringify({ ...DEFAULT_DESIGN, layout: { rows: "2", header: "center", logoSize: "large", qrSize: "small", corners: "round", order: "fields-first" } }));
    delete stored.decor;
    delete stored.stamp.effect;
    const parsed = parseCardDesign(stored);
    expect(parsed.decor).toBeNull();
    expect(parsed.stamp.effect).toBe("none");
    expect(parsed.layout).toMatchObject({ rows: "2", corners: "round", frame: "none", finish: "flat" });
    // Le dégradé reste linéaire à deux couleurs, sans nouvelle clé.
    expect(parsed.banner).toEqual(DEFAULT_DESIGN.banner);
    expect(gradientCss(bannerBackground(parsed, () => "").gradient!)).toBe("linear-gradient(135deg, #1F3A5F, #2F5C93)");
    // Tampon dessiné à l'identique : pas de calque d'effet.
    const before = svgToString(stripTree({ ...withStamp({}), layout: parsed.layout }, { type: "stamps", balance: 3, goal: 6 }, assets));
    expect(svgToString(stripTree(parsed, { type: "stamps", balance: 3, goal: 6 }, assets))).toBe(before);
  });

  it("valeurs invalides : refusées à l'envoi, remplacées à la lecture", () => {
    const bad = { ...DEFAULT_DESIGN, stamp: { ...DEFAULT_DESIGN.stamp, effect: "paillettes" }, decor: { id: "plage", opacity: 0.5 }, layout: { ...DEFAULT_DESIGN.layout, frame: "or", finish: "miroir" } };
    expect(cardDesignSchema.safeParse(bad).success).toBe(false);
    const parsed = parseCardDesign(bad);
    expect(parsed.stamp.effect).toBe("none");
    expect(parsed.decor).toBeNull();
    expect(parsed.layout).toMatchObject({ frame: "none", finish: "flat" });
    expect(cardDesignSchema.safeParse({ ...DEFAULT_DESIGN, decor: { id: "cafe", opacity: 2 } }).success).toBe(false);
    expect(cardDesignSchema.safeParse({ ...DEFAULT_DESIGN, banner: { kind: "gradient", from: "#000000", to: "#FFFFFF", angle: 90, via: "rouge" } }).success).toBe(false);
  });

  it("nouvelles options acceptées", () => {
    const rich: CardDesign = {
      ...withStamp({ shape: "cup", icon: "none", effect: "sticker" }),
      banner: { kind: "gradient", from: "#000000", via: "#FF0000", to: "#FFFFFF", angle: 90, style: "radial" },
      decor: { id: "photo-sushi", opacity: 1 },
      layout: { ...DEFAULT_DESIGN.layout, frame: "dashed", finish: "grain" },
    };
    expect(cardDesignSchema.safeParse(rich).success).toBe(true);
    expect(parseCardDesign(rich)).toEqual(rich);
  });
});

describe("formes de tampons", () => {
  it("13 silhouettes et formes de métier, l'icône dans la case", () => {
    const added = ["cup", "bean", "scissors", "mustache", "cone", "pizza", "crown", "paw", "tag", "capsule", "house", "daisy", "gear"] as const;
    for (const id of added) expect(SHAPE_IDS, id).toContain(id);
    expect(SHAPE_IDS.length).toBeGreaterThanOrEqual(36);
    for (const id of ["cup", "bean", "scissors", "mustache", "cone", "pizza", "crown", "paw", "capsule"] as const) expect(STAMP_SHAPES[id].silhouette, id).toBe(true);
    for (const id of SHAPE_IDS) {
      const { cx, cy, size } = STAMP_SHAPES[id].icon;
      expect(cx + size / 2, id).toBeLessThanOrEqual(100);
      expect(cy - size / 2, id).toBeGreaterThanOrEqual(0);
      expect(STAMP_SHAPES[id].path, id).not.toMatch(/NaN|undefined/);
    }
  });
});

describe("effets des tampons", () => {
  it("aucun effet : la forme et l'icône, comme avant", () => {
    expect(paths(filled(withStamp({ effect: "none" })))).toHaveLength(1);
  });

  it("cachet : un anneau intérieur, réduit autour du centre", () => {
    const ring = paths(filled(withStamp({ effect: "ring" })));
    expect(ring).toHaveLength(2);
    expect(ring[1]?.attrs).toMatchObject({ fill: "none", stroke: DEFAULT_DESIGN.stamp.iconColor, transform: "translate(50 50) scale(0.82) translate(-50 -50)" });
  });

  it("ombre : un calque sombre décalé, sous la case", () => {
    const [shadow, face] = paths(filled(withStamp({ effect: "shadow" })));
    expect(shadow?.attrs).toMatchObject({ fill: "#000000", transform: "translate(2.5 4.5)" });
    expect(face?.attrs.fill).toBe(DEFAULT_DESIGN.stamp.fill);
  });

  it("pastille : contour détaché et case réduite ; autocollant : bord blanc", () => {
    const badge = filled(withStamp({ effect: "badge" }));
    expect(badge.children?.[0]?.attrs).toMatchObject({ fill: "none", stroke: DEFAULT_DESIGN.stamp.fill });
    expect(badge.children?.[1]).toMatchObject({ tag: "g", attrs: { transform: "translate(50 50) scale(0.8) translate(-50 -50)" } });
    const sticker = paths(filled(withStamp({ effect: "sticker" })));
    expect(sticker[1]?.attrs).toMatchObject({ fill: "#FFFFFF", stroke: "#FFFFFF" });
  });

  it("les cases vides restent légères, quel que soit l'effet", () => {
    const reference = svgToString(empty(withStamp({ effect: "none" })));
    for (const effect of STAMP_EFFECTS) expect(svgToString(empty(withStamp({ effect }))), effect).toBe(reference);
  });

  it("toutes les formes avec tous les effets : SVG bien formé", () => {
    for (const shape of SHAPE_IDS) {
      for (const effect of STAMP_EFFECTS) {
        const svg = svgToString(stripTree(withStamp({ shape, effect, icon: "coffee" }), { type: "stamps", balance: 2, goal: 4 }, assets));
        expect(svg, `${shape} ${effect}`).not.toMatch(/NaN|undefined/);
      }
    }
  });
});

describe("dégradés et décors du bandeau", () => {
  it("radial et à trois couleurs ; même écriture pour la carte web et next/og", () => {
    expect(gradientCss({ from: "#111111", to: "#EEEEEE", angle: 45, via: "#FF0000" })).toBe("linear-gradient(45deg, #111111, #FF0000, #EEEEEE)");
    expect(gradientCss({ from: "#111111", to: "#EEEEEE", angle: 45, style: "radial" })).toBe("radial-gradient(circle at 50% 50%, #111111, #EEEEEE)");
  });

  it("décor : chemin de la bibliothèque et présence ; aucun par défaut", () => {
    expect(stripDecor(DEFAULT_DESIGN)).toBeNull();
    expect(stripDecor({ ...DEFAULT_DESIGN, decor: { id: "cafe", opacity: 0.6 } })).toEqual({ image: "/card-library/decors/cafe.png", opacity: 0.6 });
  });

  it("chaque décor existe : PNG transparent au format du bandeau (1125 × 369)", () => {
    expect(BANNER_DECOR_IDS.filter((id) => BANNER_DECORS[id].group === "photo").length).toBeGreaterThanOrEqual(12);
    expect(BANNER_DECOR_IDS.filter((id) => BANNER_DECORS[id].group === "illustration").length).toBeGreaterThanOrEqual(9);
    for (const id of BANNER_DECOR_IDS) {
      const bytes = readFileSync(join(process.cwd(), "public", bannerDecorPath(id)));
      expect(imageInfo(bytes), id).toEqual({ contentType: "image/png", width: 1125, height: 369 });
      // Couleurs indexées avec transparence (tRNS) ou RGBA : le fond de la carte se voit au travers.
      const colorType = bytes[25];
      expect(colorType === 6 || (colorType === 3 && bytes.includes(Buffer.from("tRNS"))), id).toBe(true);
    }
  });

  it("au moins 20 motifs dessinés", () => {
    expect(PATTERN_IDS.length).toBeGreaterThanOrEqual(20);
  });
});

describe("bibliothèque enrichie", () => {
  it("icônes et illustrations par métier", () => {
    for (const id of ["mustache", "barber-pole", "hair-clipper", "shaving-brush", "takeaway-cup", "moka-pot", "soda-can", "wrap", "bouquet", "perfume"]) {
      expect(Object.hasOwn(STAMP_ICONS, id), id).toBe(true);
    }
    for (const id of ["moustache", "tondeuse", "enseigne", "gobelet", "grains", "sandwich", "canette", "nuggets", "bouquet", "parfum"]) {
      expect(isArt(`art:${id}`), id).toBe(true);
    }
    expect(Object.keys(STAMP_ART).length).toBeGreaterThanOrEqual(65);
  });

  it("chaque spécialité au décor connu ; le barbier a ses nouveaux outils", () => {
    for (const s of SECTORS.flatMap((sector) => sector.specialties)) {
      if (s.decor) expect(BANNER_DECOR_IDS, s.id).toContain(s.decor);
    }
    const barbier = findSpecialty("barbier")?.specialty;
    expect(barbier?.icons[0]).toBe("razor"); // la première icône (thèmes) ne change pas
    expect(barbier?.icons).toContain("barber-pole");
    expect(barbier?.art).toContain("art:enseigne");
    expect(barbier?.decor).toBe("photo-barbier");
  });

  it("thème « Décor » : le décor du métier sur la couleur de la carte, photos entières", () => {
    const sushi = proThemes({ specialty: findSpecialty("japonais")?.specialty ?? null, color: "#1E63B6", style: null }).find((t) => t.id === "decor");
    expect(sushi?.design.decor).toEqual({ id: "photo-sushi", opacity: 1 });
    expect(sushi?.design.banner).toEqual({ kind: "color", color: sushi?.design.colors.background });
    expect(proThemes({ specialty: findSpecialty("dentiste")?.specialty ?? null, color: "#0E7490", style: null }).some((t) => t.id === "decor")).toBe(false);
  });

  it("nouveaux modèles : silhouettes, décors et effets ; un modèle remplace le décor", () => {
    const byId = (id: string) => CARD_TEMPLATES.find((t) => t.id === id)?.design;
    expect(byId("gentleman")?.stamp).toMatchObject({ shape: "mustache", icon: "none" });
    expect(byId("torrefacteur")?.decor).toEqual({ id: "cafe", opacity: 0.4 });
    expect(byId("snack-pop")?.stamp.effect).toBe("sticker");
    const withDecor = { ...DEFAULT_DESIGN, decor: { id: "fete" as const, opacity: 0.5 } };
    expect(applyTemplate(withDecor, CARD_TEMPLATES.find((t) => t.id === "classique")!).decor).toBeNull();
    expect(CARD_TEMPLATES.length).toBeGreaterThanOrEqual(80);
  });
});
