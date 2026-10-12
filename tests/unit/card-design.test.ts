// Bibliothèque de design des cartes : schéma, modèles, géométrie des tampons, rendu SVG.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STAMP_ICONS, STAMP_ICON_IDS } from "@/lib/card-design/icons";
import { BANNER_LIBRARY_IDS, bannerLibraryPath, STAMP_ART, stampArtPath, type StampArtId } from "@/lib/card-design/library";
import { stampGrid, STRIP, stripTree, svgToString, type RenderAssets, type SvgNode } from "@/lib/card-design/render";
import { cardDesignSchema, DEFAULT_DESIGN, designHash, parseCardDesign, type CardDesign } from "@/lib/card-design/schema";
import { SHAPE_IDS, STAMP_SHAPES } from "@/lib/card-design/shapes";
import { applyTemplate, CARD_TEMPLATES } from "@/lib/card-design/templates";

const assets: RenderAssets = { art: (id, variant) => `/art/${id}-${variant}.png`, logo: "/logo.png" };
const design = (changes: Partial<CardDesign> = {}): CardDesign => ({ ...DEFAULT_DESIGN, ...changes });
const stampGroups = (tree: SvgNode) => tree.children ?? [];
const walk = (node: SvgNode): SvgNode[] => [node, ...(node.children ?? []).flatMap(walk)];

describe("parseCardDesign", () => {
  it("reprend l'ancien format { bg, fg, label, rulesText }", () => {
    const parsed = parseCardDesign({ bg: "#112233", fg: "#FAFAFA", label: "#AABBCC", rulesText: "1 tampon par coupe" });
    expect(parsed.version).toBe(2);
    expect(parsed.colors).toEqual({ background: "#112233", text: "#FAFAFA", label: "#AABBCC" });
    expect(parsed.stamp.fill).toBe("#FAFAFA");
    expect(parsed.banner).toEqual({ kind: "color", color: "#112233" });
    expect(parsed.rulesText).toBe("1 tampon par coupe");
  });

  it("design absent ou vide (programme jamais personnalisé) : celui de FidéliPass, complet", () => {
    expect(parseCardDesign(null)).toEqual(DEFAULT_DESIGN);
    expect(parseCardDesign({})).toEqual(DEFAULT_DESIGN);
    expect(parseCardDesign({})).not.toBe(DEFAULT_DESIGN); // copie : le modèle par défaut reste intact
  });

  it("une valeur invalide reprend sa valeur par défaut sans toucher au reste", () => {
    const parsed = parseCardDesign({
      ...DEFAULT_DESIGN,
      colors: { background: "rouge", text: "#000000", label: "#111111" },
      stamp: { ...DEFAULT_DESIGN.stamp, shape: "triangle", icon: "art:inconnu" },
    });
    expect(parsed.colors).toEqual({ background: DEFAULT_DESIGN.colors.background, text: "#000000", label: "#111111" });
    expect(parsed.stamp.shape).toBe(DEFAULT_DESIGN.stamp.shape);
    expect(parsed.stamp.icon).toBe(DEFAULT_DESIGN.stamp.icon);
  });

  it("un design valide passe tel quel", () => {
    const custom = design({ stamp: { ...DEFAULT_DESIGN.stamp, shape: "heart", icon: "art:sushi" }, banner: { kind: "library", id: "sushi", dim: 0.3 } });
    expect(parseCardDesign(custom)).toEqual(custom);
  });
});

describe("cardDesignSchema (envoi par le patron)", () => {
  it("refuse une couleur, une forme ou une icône inconnues", () => {
    expect(cardDesignSchema.safeParse(design({ colors: { ...DEFAULT_DESIGN.colors, text: "blanc" } })).success).toBe(false);
    expect(cardDesignSchema.safeParse({ ...DEFAULT_DESIGN, stamp: { ...DEFAULT_DESIGN.stamp, shape: "triangle" } }).success).toBe(false);
    expect(cardDesignSchema.safeParse({ ...DEFAULT_DESIGN, stamp: { ...DEFAULT_DESIGN.stamp, icon: "licorne" } }).success).toBe(false);
  });

  it("accepte icônes, tampons illustrés, logo et bannières de la bibliothèque", () => {
    for (const icon of ["coffee", "art:pizza", "logo", "none"]) {
      expect(cardDesignSchema.safeParse({ ...DEFAULT_DESIGN, stamp: { ...DEFAULT_DESIGN.stamp, icon } }).success).toBe(true);
    }
    expect(cardDesignSchema.safeParse(design({ banner: { kind: "library", id: "cafe", dim: 0.2 } })).success).toBe(true);
    expect(cardDesignSchema.safeParse({ ...DEFAULT_DESIGN, banner: { kind: "library", id: "plage", dim: 0.2 } }).success).toBe(false);
  });
});

describe("modèles", () => {
  it("chaque modèle est un design valide, avec un identifiant unique", () => {
    for (const t of CARD_TEMPLATES) expect(cardDesignSchema.safeParse(t.design).success, t.id).toBe(true);
    expect(new Set(CARD_TEMPLATES.map((t) => t.id)).size).toBe(CARD_TEMPLATES.length);
  });

  it("appliquer un modèle garde la photo, le logo et les textes du commerce", () => {
    const mine = design({
      banner: { kind: "image", mediaId: "11111111-1111-4111-8111-111111111111", dim: 0.4 },
      logo: { mediaId: "22222222-2222-4222-8222-222222222222", showName: false },
      balanceLabel: "COUPES",
      rulesText: "Une coupe offerte au bout de 10.",
    });
    const sushi = CARD_TEMPLATES.find((t) => t.id === "sushi");
    if (!sushi) throw new Error("modèle sushi attendu");
    const result = applyTemplate(mine, sushi);
    expect(result.stamp).toEqual(sushi.design.stamp);
    expect(result.colors).toEqual(sushi.design.colors);
    expect(result.banner).toEqual(mine.banner);
    expect(result.logo).toEqual(mine.logo);
    expect(result.balanceLabel).toBe("COUPES");
    expect(result.rulesText).toBe(mine.rulesText);
  });
});

describe("designHash", () => {
  it("stable pour un même design, différent dès qu'un détail change", () => {
    expect(designHash(design())).toBe(designHash(design()));
    expect(designHash(design())).not.toBe(designHash(design({ balanceLabel: "COUPES" })));
    expect(designHash(design())).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe("stampGrid", () => {
  it("10 tampons : 2 rangées de 5, tous dans le bandeau", () => {
    const { size, positions } = stampGrid(10, STRIP.width, STRIP.height);
    expect(positions).toHaveLength(10);
    expect(new Set(positions.map((p) => p.y)).size).toBe(2);
    for (const p of positions) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x + size).toBeLessThanOrEqual(STRIP.width);
      expect(p.y + size).toBeLessThanOrEqual(STRIP.height);
    }
  });

  it("dernière rangée incomplète : centrée", () => {
    const { size, positions } = stampGrid(7, STRIP.width, STRIP.height);
    const rows = [...new Set(positions.map((p) => p.y))];
    expect(rows).toHaveLength(2);
    const last = positions.filter((p) => p.y === rows[1]);
    const left = last[0]?.x ?? 0;
    const right = (last.at(-1)?.x ?? 0) + size;
    expect(Math.abs(left - (STRIP.width - right))).toBeLessThan(1);
  });

  it("peu de tampons : une seule rangée, cases plus grandes", () => {
    const three = stampGrid(3, STRIP.width, STRIP.height);
    expect(new Set(three.positions.map((p) => p.y)).size).toBe(1);
    expect(three.size).toBeGreaterThan(stampGrid(10, STRIP.width, STRIP.height).size);
  });
});

describe("stripTree", () => {
  it("une case par tampon de l'objectif, remplies selon le solde (borné)", () => {
    const tree = stripTree(design(), { type: "stamps", balance: 3, goal: 10 }, assets);
    expect(stampGroups(tree)).toHaveLength(10);
    const fills = stampGroups(tree).map((g) => g.children?.[0]?.attrs.fill);
    expect(fills.filter((f) => f === DEFAULT_DESIGN.stamp.fill)).toHaveLength(3);
    const over = stripTree(design(), { type: "stamps", balance: 55, goal: 10 }, assets);
    expect(stampGroups(over).every((g) => g.children?.[0]?.attrs.fill === DEFAULT_DESIGN.stamp.fill)).toBe(true);
  });

  it("dernière case : l'icône de la récompense, même vide", () => {
    const tree = stripTree(design({ stamp: { ...DEFAULT_DESIGN.stamp, icon: "coffee", rewardIcon: "art:cadeau" } }), { type: "stamps", balance: 0, goal: 5 }, assets);
    const last = stampGroups(tree).at(-1);
    expect(walk(last ?? { tag: "g", attrs: {} }).some((n) => n.tag === "image" && n.attrs.href === "/art/cadeau-empty.png")).toBe(true);
  });

  it("tampon illustré : version couleur si rempli, grise si vide", () => {
    const tree = stripTree(design({ stamp: { ...DEFAULT_DESIGN.stamp, icon: "art:pizza", emptyIcon: true, rewardIcon: "none" } }), { type: "stamps", balance: 1, goal: 2 }, assets);
    const hrefs = walk(tree).filter((n) => n.tag === "image").map((n) => n.attrs.href);
    expect(hrefs).toEqual(["/art/pizza-color.png", "/art/pizza-empty.png"]);
  });

  it("programme à points : barre de progression et case de la récompense", () => {
    const tree = stripTree(design(), { type: "points", balance: 50, goal: 100 }, assets);
    const rects = (tree.children ?? []).filter((n) => n.tag === "rect");
    expect(rects).toHaveLength(2);
    expect(Number(rects[1]?.attrs.width)).toBeLessThan(Number(rects[0]?.attrs.width));
  });

  it("toutes les formes et icônes produisent un SVG bien formé", () => {
    for (const shape of SHAPE_IDS) {
      for (const icon of STAMP_ICON_IDS) {
        const svg = svgToString(stripTree(design({ stamp: { ...DEFAULT_DESIGN.stamp, shape, icon } }), { type: "stamps", balance: 1, goal: 2 }, assets));
        expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
        expect(svg).not.toContain("undefined");
      }
    }
  });

  it("svgToString échappe les valeurs d'attributs", () => {
    expect(svgToString({ tag: "image", attrs: { href: '/a?b=1&c="x"<' } })).toBe('<image href="/a?b=1&amp;c=&quot;x&quot;&lt;"/>');
  });
});

describe("bibliothèque d'images", () => {
  const publicDir = join(process.cwd(), "public");

  it("chaque tampon illustré existe en couleur et en gris", () => {
    for (const id of Object.keys(STAMP_ART) as StampArtId[]) {
      expect(existsSync(join(publicDir, stampArtPath(id, "color"))), id).toBe(true);
      expect(existsSync(join(publicDir, stampArtPath(id, "empty"))), `${id} (gris)`).toBe(true);
    }
  });

  it("chaque bannière de la bibliothèque existe", () => {
    for (const id of BANNER_LIBRARY_IDS) expect(existsSync(join(publicDir, bannerLibraryPath(id))), id).toBe(true);
  });

  it("chaque forme a un tracé et chaque icône au moins un élément", () => {
    for (const id of SHAPE_IDS) expect(STAMP_SHAPES[id].path).toMatch(/^M.*Z$/);
    for (const id of STAMP_ICON_IDS) expect(STAMP_ICONS[id].nodes.length).toBeGreaterThan(0);
  });
});
