// Éditeur de carte (navigateur) : recherche dans la bibliothèque, cadrage et réduction des images.
import { describe, expect, it } from "vitest";
import { STAMP_ICON_IDS } from "@/lib/card-design/icons";
import { STAMP_ART } from "@/lib/card-design/library";
import {
  base64Bytes,
  CENTERED,
  contrastRatio,
  coverSource,
  dataUrlBase64,
  dragFocus,
  googleTextColor,
  logoSize,
  logoTooSmall,
  normalize,
  searchArt,
  searchIcons,
} from "@/lib/client/card-editor";

describe("recherche dans la bibliothèque", () => {
  it("sans accents ni majuscules, sur le libellé et les mots-clés", () => {
    expect(normalize("  Café Crème ")).toBe("cafe creme");
    expect(searchIcons("cafe", "all")).toContain("coffee");
    expect(searchIcons("CISEAUX", "all")).toContain("scissors");
    expect(searchArt("japonais")).toEqual(expect.arrayContaining(["sushi", "ramen"]));
    expect(searchArt("")).toHaveLength(Object.keys(STAMP_ART).length);
    expect(searchIcons("pharmacie", "all")).toEqual(expect.arrayContaining(["pill", "cross"]));
  });

  it("filtre par thème ; recherche vide = tout le thème", () => {
    expect(searchIcons("", "all")).toEqual(STAMP_ICON_IDS);
    const beauty = searchIcons("", "beauty");
    expect(beauty.length).toBeGreaterThan(3);
    expect(beauty).not.toContain("coffee");
    expect(searchIcons("licorne volante", "all")).toEqual([]);
  });
});

describe("cadrage de la bannière (cover)", () => {
  const frame = { width: 1125, height: 369 };

  it("photo carrée centrée : bande horizontale au milieu, sans déformation", () => {
    const { sx, sy, sw, sh } = coverSource({ width: 2000, height: 2000 }, frame, CENTERED);
    expect(sw).toBe(2000);
    expect(sw / sh).toBeCloseTo(1125 / 369);
    expect(sx).toBe(0);
    expect(sy).toBeCloseTo((2000 - sh) / 2);
  });

  it("position et zoom : haut de la photo, zone deux fois plus petite", () => {
    const top = coverSource({ width: 2000, height: 2000 }, frame, { x: 0.5, y: 0, zoom: 2 });
    expect(top.sy).toBe(0);
    expect(top.sw).toBe(1000);
    expect(top.sx).toBe(500);
  });

  it("glisser vers le bas montre le haut de la photo, sans dépasser le bord", () => {
    const photo = { width: 2000, height: 2000 };
    const moved = dragFocus(CENTERED, photo, frame, 500, 0, 40);
    expect(moved.y).toBeLessThan(0.5);
    expect(dragFocus(CENTERED, photo, frame, 500, 0, 10_000).y).toBe(0);
    expect(dragFocus(CENTERED, photo, frame, 500, 300, 0).x).toBe(0.5); // rien à décaler en largeur
  });
});

describe("réduction du logo", () => {
  it("jamais agrandi, réduit au côté demandé en gardant les proportions", () => {
    expect(logoSize({ width: 300, height: 120 }, 800)).toEqual({ width: 300, height: 120 });
    expect(logoSize({ width: 2000, height: 1000 }, 800)).toEqual({ width: 800, height: 400 });
  });

  it("logo très allongé : pas sous 64 px de haut ; logo minuscule refusé", () => {
    expect(logoSize({ width: 3000, height: 100 }, 800)).toEqual({ width: 1920, height: 64 });
    expect(logoTooSmall({ width: 40, height: 40 })).toBe(true);
    expect(logoTooSmall({ width: 64, height: 200 })).toBe(false);
  });
});

describe("envoi et lisibilité", () => {
  it("base64 extrait d'une data URL et poids réel", () => {
    expect(dataUrlBase64("data:image/png;base64,QUJD")).toBe("QUJD");
    expect(base64Bytes("QUJD")).toBe(3);
    expect(base64Bytes("QUI=")).toBe(2);
    expect(base64Bytes("QQ==")).toBe(1);
  });

  it("contraste WCAG et couleur du texte choisie par Google", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21);
    expect(contrastRatio("#1F3A5F", "#1F3A5F")).toBe(1);
    expect(googleTextColor("#1F3A5F")).toBe("#FFFFFF");
    expect(googleTextColor("#FFF3E0")).toBe("#1F1F1F");
  });
});
