// Bibliothèque de design des cartes : schéma, modèles, géométrie des tampons, rendu SVG.
import { existsSync } from "node:fs";
import { translator } from "@/lib/i18n/catalog";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { backdropPhoto, bannerBackground, designAssetUrls, gradientCss, walletStripBackground } from "@/lib/card-design/banner";
import { FONT_IDS } from "@/lib/card-design/fonts";
import { ICON_CATEGORIES, STAMP_ICONS, STAMP_ICON_IDS } from "@/lib/card-design/icons";
import { BANNER_LIBRARY_IDS, bannerLibraryPath, STAMP_ART, stampArtPath, type StampArtId } from "@/lib/card-design/library";
import { applyPalette, PALETTES } from "@/lib/card-design/palettes";
import { PATTERN_IDS, patternTree } from "@/lib/card-design/patterns";
import { stampGrid, STRIP, stripTree, svgToString, type RenderAssets, type SvgNode } from "@/lib/card-design/render";
import { cardDesignSchema, DEFAULT_DESIGN, designHash, designMediaIds, NO_FIELD, parseCardDesign, type CardDesign } from "@/lib/card-design/schema";
import { SHAPE_IDS, STAMP_SHAPES } from "@/lib/card-design/shapes";
import { applyTemplate, CARD_TEMPLATES, TEMPLATE_GROUPS } from "@/lib/card-design/templates";
import { cardTexts } from "@/lib/card-design/texts";
import { contrastRatio } from "@/lib/client/card-editor";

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

  it("design enregistré avant les nouvelles options : tout est repris, les nouveautés prennent leur valeur par défaut", () => {
    const oldStamp = Object.fromEntries(Object.entries(DEFAULT_DESIGN.stamp).filter(([key]) => key !== "tilt" && key !== "numbers"));
    const stored = {
      ...DEFAULT_DESIGN,
      stamp: { ...oldStamp, shape: "heart" },
      banner: { kind: "gradient", from: "#112233", to: "#445566" },
      fields: [
        { kind: "firstName", label: "" },
        { kind: "reward", label: "Cadeau" },
      ],
    };
    const parsed = parseCardDesign(stored);
    expect(parsed.stamp).toMatchObject({ shape: "heart", tilt: false, numbers: false });
    expect(parsed.banner).toEqual({ kind: "gradient", from: "#112233", to: "#445566", angle: 135 });
    expect(parsed.fields).toEqual([
      { kind: "firstName", label: "", value: "" },
      { kind: "reward", label: "Cadeau", value: "" },
      NO_FIELD, // champs 3 et 4, ajoutés depuis : vides
      NO_FIELD,
    ]);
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

  it("nouvelles options : motif, angle du dégradé, pointillés, penché, numéros, texte libre", () => {
    const rich = design({
      stamp: { ...DEFAULT_DESIGN.stamp, shape: "postage", empty: "dashed", tilt: true, numbers: true },
      banner: { kind: "pattern", pattern: "confetti", background: "#FFFFFF", color: "#E91E63", strength: 0.5 },
      fields: [{ kind: "custom", label: "Offre", value: "-10 % le mardi" }, { kind: "reward", label: "", value: "" }, NO_FIELD, NO_FIELD],
    });
    expect(cardDesignSchema.safeParse(rich).success).toBe(true);
    expect(cardDesignSchema.safeParse(design({ banner: { kind: "gradient", from: "#000000", to: "#FFFFFF", angle: 400 } })).success).toBe(false);
    expect(cardDesignSchema.safeParse({ ...rich, banner: { ...rich.banner, pattern: "léopard" } }).success).toBe(false);
    expect(cardDesignSchema.safeParse({ ...rich, fields: [{ kind: "custom", label: "", value: "x".repeat(31) }, rich.fields[1]] }).success).toBe(false);
  });
});

const common = translator("fr", "common");

describe("textes de la carte", () => {
  it("champ libre : le texte du patron, le même pour tous les clients", () => {
    const texts = cardTexts(design({ fields: [{ kind: "custom", label: "Offre", value: "-10 % le mardi" }, { kind: "custom", label: "", value: "" }, NO_FIELD, NO_FIELD] }), {
      type: "stamps",
      balance: 2,
      goal: 10,
      rewardLabel: "Café offert",
      firstName: "Lina",
    }, common);
    expect(texts.fields).toEqual([
      { key: "field1", kind: "custom", label: "OFFRE", value: "-10 % le mardi" },
      { key: "field2", kind: "custom", label: "INFO", value: "—" },
    ]);
  });
});

describe("modèles", () => {
  it("chaque modèle est un design valide, avec un identifiant unique", () => {
    for (const t of CARD_TEMPLATES) expect(cardDesignSchema.safeParse(t.design).success, t.id).toBe(true);
    expect(new Set(CARD_TEMPLATES.map((t) => t.id)).size).toBe(CARD_TEMPLATES.length);
  });

  it("plus de 50 modèles, répartis dans toutes les familles", () => {
    expect(CARD_TEMPLATES.length).toBeGreaterThanOrEqual(50);
    for (const group of TEMPLATE_GROUPS) expect(CARD_TEMPLATES.filter((t) => t.group === group.id).length, group.id).toBeGreaterThanOrEqual(5);
  });

  it("texte lisible sur le fond de chaque modèle (contraste ≥ 4,5:1, libellés ≥ 3:1)", () => {
    for (const t of CARD_TEMPLATES) {
      expect(contrastRatio(t.design.colors.text, t.design.colors.background), `${t.id} texte`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.design.colors.label, t.design.colors.background), `${t.id} libellés`).toBeGreaterThanOrEqual(3);
    }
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

describe("palettes", () => {
  it("couleurs valides et lisibles : texte ≥ 4,5:1, libellés et icône du tampon ≥ 3:1", () => {
    expect(PALETTES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(PALETTES.map((p) => p.id)).size).toBe(PALETTES.length);
    for (const p of PALETTES) {
      expect(cardDesignSchema.safeParse(applyPalette(DEFAULT_DESIGN, p)).success, p.id).toBe(true);
      expect(contrastRatio(p.colors.text, p.colors.background), `${p.id} texte`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.colors.label, p.colors.background), `${p.id} libellés`).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(p.stamp.iconColor, p.stamp.fill), `${p.id} icône`).toBeGreaterThanOrEqual(3);
    }
  });

  it("une palette recolore le dégradé ou le motif, jamais une photo", () => {
    const palette = PALETTES[3]!;
    expect(applyPalette(DEFAULT_DESIGN, palette).banner).toEqual({ kind: "gradient", from: palette.banner.from, to: palette.banner.to, angle: 135 });
    const photo = design({ banner: { kind: "library", id: "cafe", dim: 0.3 } });
    expect(applyPalette(photo, palette).banner).toEqual(photo.banner);
    const pattern = applyPalette(design({ banner: { kind: "pattern", pattern: "dots", background: "#000000", color: "#FFFFFF", strength: 0.4 } }), palette);
    expect(pattern.banner).toEqual({ kind: "pattern", pattern: "dots", background: palette.banner.from, color: palette.stamp.fill, strength: 0.4 });
  });
});

describe("bannières à motif et dégradé orienté", () => {
  it("chaque motif produit un SVG bien formé, opacité bornée", () => {
    for (const id of PATTERN_IDS) {
      const tree = patternTree(id, "#FF0000", 0.4);
      expect(walk(tree).length, id).toBeGreaterThan(2);
      const svg = svgToString(tree);
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
      expect(svg).not.toContain("undefined");
      expect(svg).not.toContain("NaN");
    }
    expect(patternTree("dots", "#000000", 5).children?.[0]?.attrs.opacity).toBe(1);
  });

  it("fond du bandeau : motif sur sa couleur, dégradé dans sa direction", () => {
    const pattern = bannerBackground(design({ banner: { kind: "pattern", pattern: "stars", background: "#101010", color: "#FFD700", strength: 0.3 } }), () => "");
    expect(pattern).toMatchObject({ color: "#101010", pattern: { id: "stars", color: "#FFD700", strength: 0.3 }, image: null });
    const gradient = bannerBackground(design({ banner: { kind: "gradient", from: "#000000", to: "#FFFFFF", angle: 90 } }), () => "");
    expect(gradientCss(gradient.gradient!)).toBe("linear-gradient(90deg, #000000, #FFFFFF)");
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

  it("tampons penchés : seules les cases remplies tournent, toujours du même angle", () => {
    const tilted = design({ stamp: { ...DEFAULT_DESIGN.stamp, tilt: true } });
    const groups = stampGroups(stripTree(tilted, { type: "stamps", balance: 3, goal: 6 }, assets));
    const transforms = groups.map((g) => String(g.attrs.transform));
    expect(transforms.slice(0, 3).every((t) => /rotate\(-?\d+ 50 50\)$/.test(t))).toBe(true);
    expect(transforms.slice(3).some((t) => t.includes("rotate"))).toBe(false);
    expect(stampGroups(stripTree(tilted, { type: "stamps", balance: 3, goal: 6 }, assets)).map((g) => g.attrs.transform)).toEqual(transforms);
  });

  it("cases numérotées : un chiffre dessiné par case vide, la case cadeau garde son icône", () => {
    const numbered = design({ stamp: { ...DEFAULT_DESIGN.stamp, numbers: true, rewardIcon: "art:cadeau" } });
    const groups = stampGroups(stripTree(numbered, { type: "stamps", balance: 2, goal: 12 }, assets));
    const digitPaths = (g: SvgNode) => walk(g).filter((n) => n.tag === "path" && String(n.attrs.transform ?? "").includes("scale")).length;
    expect(digitPaths(groups[2]!)).toBe(1); // case 3
    expect(digitPaths(groups[9]!)).toBe(2); // case 10 : deux chiffres
    expect(walk(groups[11]!).some((n) => n.tag === "image" && n.attrs.href === "/art/cadeau-empty.png")).toBe(true);
    expect(digitPaths(groups[0]!)).toBe(0); // case remplie
  });

  it("cases vides en pointillés", () => {
    const tree = stripTree(design({ stamp: { ...DEFAULT_DESIGN.stamp, empty: "dashed" } }), { type: "stamps", balance: 0, goal: 3 }, assets);
    expect(stampGroups(tree).every((g) => g.children?.[0]?.attrs["stroke-dasharray"] === "8 7")).toBe(true);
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

  it("une bibliothèque fournie : 20 formes, 200 icônes dans tous les thèmes, 50 illustrations, 35 photos", () => {
    expect(SHAPE_IDS.length).toBeGreaterThanOrEqual(20);
    expect(STAMP_ICON_IDS.length).toBeGreaterThanOrEqual(200);
    for (const c of ICON_CATEGORIES) expect(STAMP_ICON_IDS.filter((id) => STAMP_ICONS[id].category === c.id).length, c.id).toBeGreaterThanOrEqual(2);
    expect(Object.keys(STAMP_ART).length).toBeGreaterThanOrEqual(50);
    expect(BANNER_LIBRARY_IDS.length).toBeGreaterThanOrEqual(35);
  });

  it("l'icône de chaque forme reste dans la forme (repère 100 × 100)", () => {
    for (const id of SHAPE_IDS) {
      const { cx, cy, size } = STAMP_SHAPES[id].icon;
      expect(cx - size / 2, id).toBeGreaterThanOrEqual(0);
      expect(cy + size / 2, id).toBeLessThanOrEqual(100);
    }
  });
});

describe("police, photo de fond et disposition", () => {
  const MEDIA = "22222222-2222-4222-8222-222222222222";

  it("un design enregistré avant ces options : valeurs par défaut, champs 3 et 4 vides", () => {
    const older = Object.fromEntries(Object.entries(DEFAULT_DESIGN).filter(([key]) => !["font", "layout", "backdrop"].includes(key)));
    const parsed = parseCardDesign({ ...older, fields: DEFAULT_DESIGN.fields.slice(0, 2) });
    expect(parsed.font).toBe("system");
    expect(parsed.layout).toEqual(DEFAULT_DESIGN.layout);
    expect(parsed.backdrop).toEqual({ kind: "color" });
    expect(parsed.fields).toHaveLength(4);
    expect(parsed.fields.slice(2)).toEqual([NO_FIELD, NO_FIELD]);
    // L'API accepte aussi l'ancien envoi à deux champs, complété de la même façon.
    const strict = cardDesignSchema.parse({ ...older, fields: DEFAULT_DESIGN.fields.slice(0, 2) });
    expect(strict.fields).toHaveLength(4);
    expect(strict.layout.rows).toBe("auto");
  });

  it("valeurs invalides : refusées à l'envoi, remplacées à la lecture", () => {
    const bad = { ...DEFAULT_DESIGN, font: "comic-sans", layout: { ...DEFAULT_DESIGN.layout, rows: "5", qrSize: "géant" } };
    expect(cardDesignSchema.safeParse(bad).success).toBe(false);
    const parsed = parseCardDesign(bad);
    expect(parsed.font).toBe("system");
    expect(parsed.layout).toEqual({ ...DEFAULT_DESIGN.layout });
    expect(cardDesignSchema.safeParse({ ...DEFAULT_DESIGN, backdrop: { kind: "image", mediaId: "pas-un-uuid", dim: 0.3, blur: false } }).success).toBe(false);
    expect(cardDesignSchema.safeParse({ ...DEFAULT_DESIGN, backdrop: { kind: "library", id: "barbier", dim: 0.9, blur: true } }).success).toBe(false);
    expect(cardDesignSchema.safeParse({ ...DEFAULT_DESIGN, fields: [...DEFAULT_DESIGN.fields, NO_FIELD] }).success).toBe(false); // cinq champs
    for (const font of FONT_IDS) expect(cardDesignSchema.safeParse({ ...DEFAULT_DESIGN, font }).success).toBe(true);
  });

  it("photo de fond : carte web derrière les tampons, bandeau des cartes Apple et Google", () => {
    const toUrl = (id: string) => `/media/${id}`;
    const withPhoto = design({ backdrop: { kind: "image", mediaId: MEDIA, dim: 0.4, blur: true }, banner: { kind: "gradient", from: "#000000", to: "#FFFFFF", angle: 90 } });
    expect(backdropPhoto(withPhoto, toUrl)).toEqual({ image: `/media/${MEDIA}`, dim: 0.4, blur: true });
    expect(walletStripBackground(withPhoto, toUrl)).toMatchObject({ image: `/media/${MEDIA}`, photo: "backdrop", dim: 0.4, gradient: null });
    expect(designMediaIds(withPhoto)).toEqual({ banner: null, logo: null, backdrop: MEDIA });
    expect(designAssetUrls(withPhoto, "barbier-demo").backdropUrl).toBe(`/api/v1/public/merchants/barbier-demo/media/${MEDIA}`);

    const library = design({ backdrop: { kind: "library", id: "barbier", dim: 0.2, blur: false } });
    expect(walletStripBackground(library, toUrl)).toMatchObject({ image: bannerLibraryPath("barbier"), photo: "library" });
    // Fond uni : le bandeau reste celui choisi.
    expect(backdropPhoto(DEFAULT_DESIGN, toUrl)).toBeNull();
    expect(walletStripBackground(DEFAULT_DESIGN, toUrl)).toEqual(bannerBackground(DEFAULT_DESIGN, toUrl));
    expect(designAssetUrls(DEFAULT_DESIGN, "barbier-demo").backdropUrl).toBeNull();
  });

  it("rangées de tampons imposées, jamais de rangée vide ; « auto » inchangé", () => {
    const rowsOf = (grid: ReturnType<typeof stampGrid>) => new Set(grid.positions.map((p) => p.y)).size;
    expect(rowsOf(stampGrid(10, STRIP.width, STRIP.height, "1"))).toBe(1);
    expect(rowsOf(stampGrid(10, STRIP.width, STRIP.height, "2"))).toBe(2);
    expect(rowsOf(stampGrid(10, STRIP.width, STRIP.height, "3"))).toBe(3);
    expect(rowsOf(stampGrid(4, STRIP.width, STRIP.height, "3"))).toBe(2); // 2 + 2 plutôt qu'une rangée vide
    expect(rowsOf(stampGrid(1, STRIP.width, STRIP.height, "3"))).toBe(1);
    expect(stampGrid(10, STRIP.width, STRIP.height, "auto")).toEqual(stampGrid(10, STRIP.width, STRIP.height));
    for (const rows of ["1", "2", "3"] as const) expect(stampGrid(12, STRIP.width, STRIP.height, rows).positions).toHaveLength(12);
    const tree = stripTree(design({ layout: { ...DEFAULT_DESIGN.layout, rows: "1" } }), { type: "stamps", balance: 3, goal: 8 }, assets);
    expect(new Set(stampGroups(tree).map((g) => String(g.attrs.transform).split(" ")[1])).size).toBe(1);
  });

  it("quatre champs : clés distinctes, champs vides ignorés", () => {
    const texts = cardTexts(
      design({
        fields: [
          { kind: "firstName", label: "", value: "" },
          { kind: "none", label: "", value: "" },
          { kind: "custom", label: "Instagram", value: "@barbier" },
          { kind: "remaining", label: "", value: "" },
        ],
      }),
      { type: "stamps", balance: 3, goal: 10, rewardLabel: "Coupe offerte", firstName: "Lina" },
      common,
    );
    expect(texts.fields.map((f) => [f.key, f.label, f.value])).toEqual([
      ["field1", "PRÉNOM", "Lina"],
      ["field3", "INSTAGRAM", "@barbier"],
      ["field4", "AVANT LA RÉCOMPENSE", "7 tampons"],
    ]);
  });

  it("un modèle garde la police, la disposition et la photo de fond envoyée ; pas celle de la bibliothèque", () => {
    const sushi = CARD_TEMPLATES.find((t) => t.id === "sushi");
    if (!sushi) throw new Error("modèle sushi attendu");
    const mine = design({
      font: "elegant",
      layout: { ...DEFAULT_DESIGN.layout, rows: "3", header: "center", corners: "square" },
      backdrop: { kind: "image", mediaId: MEDIA, dim: 0.3, blur: false },
    });
    const applied = applyTemplate(mine, sushi);
    expect(applied.font).toBe("elegant");
    expect(applied.layout).toEqual(mine.layout);
    expect(applied.backdrop).toEqual(mine.backdrop);
    expect(applied.colors).toEqual(sushi.design.colors);
    expect(applyTemplate(design({ backdrop: { kind: "library", id: "cafe", dim: 0.3, blur: true } }), sushi).backdrop).toEqual({ kind: "color" });
  });
});
