// Images Wallet dessinées côté serveur (next/og) : PNG valides, aux dimensions demandées.
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderLogoPng, renderStripPng } from "@/lib/card-design/png";
import { DEFAULT_DESIGN } from "@/lib/card-design/schema";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { imageInfo } from "@/lib/media/image-info";

const template = (id: string) => {
  const found = CARD_TEMPLATES.find((t) => t.id === id);
  if (!found) throw new Error(`modèle ${id} attendu`);
  return found.design;
};
const libraryFile = (path: string) => readFileSync(join(process.cwd(), "public", path));

describe("renderStripPng", () => {
  it("bandeau Apple @3x : PNG 1125 × 369, photo de la bibliothèque et tampons illustrés", async () => {
    const png = await renderStripPng(template("sushi"), { type: "stamps", balance: 4, goal: 10 }, { banner: null, logo: null, backdrop: null }, { width: 1125, height: 369 });
    expect(imageInfo(png)).toEqual({ contentType: "image/png", width: 1125, height: 369 });
    if (process.env.FP_KEEP_PNG) writeFileSync(join(tmpdir(), "fp-strip-sushi.png"), png);
  }, 30_000);

  it("photo envoyée par le commerce et logo dans les tampons", async () => {
    const photo = libraryFile("/card-library/banners/cafe.jpg");
    const logo = libraryFile("/card-library/stamps/cafe.png");
    const design = {
      ...DEFAULT_DESIGN,
      stamp: { ...DEFAULT_DESIGN.stamp, icon: "logo" as const },
      banner: { kind: "image" as const, mediaId: "11111111-1111-4111-8111-111111111111", dim: 0.3 },
    };
    const png = await renderStripPng(
      design,
      { type: "stamps", balance: 2, goal: 6 },
      { banner: { contentType: "image/jpeg", bytes: photo, width: 1125, height: 369 }, logo: { contentType: "image/png", bytes: logo, width: 256, height: 256 }, backdrop: null },
      { width: 750, height: 246 },
    );
    expect(imageInfo(png)).toMatchObject({ width: 750, height: 246 });
    if (process.env.FP_KEEP_PNG) writeFileSync(join(tmpdir(), "fp-strip-logo.png"), png);
  }, 30_000);

  it("photo de fond de la carte web : elle devient le bandeau, recadrée", async () => {
    const photo = libraryFile("/card-library/banners/cafe.jpg");
    const design = { ...DEFAULT_DESIGN, backdrop: { kind: "image" as const, mediaId: "33333333-3333-4333-8333-333333333333", dim: 0.3, blur: true } };
    const portrait = { contentType: "image/jpeg", bytes: photo, width: 1125, height: 369 };
    const png = await renderStripPng(design, { type: "stamps", balance: 3, goal: 8 }, { banner: null, logo: null, backdrop: portrait }, { width: 750, height: 246 });
    expect(imageInfo(png)).toMatchObject({ width: 750, height: 246 });
    // Sans l'image du commerce (supprimée), le bandeau reste dessiné : couleur de la carte.
    const fallback = await renderStripPng(design, { type: "stamps", balance: 3, goal: 8 }, { banner: null, logo: null, backdrop: null }, { width: 375, height: 123 });
    expect(imageInfo(fallback)).toMatchObject({ width: 375, height: 123 });
  }, 30_000);

  it("décor détouré, dégradé radial à trois couleurs et tampons à effet : dessinés dans le bandeau", async () => {
    const state = { type: "stamps" as const, balance: 3, goal: 8 };
    const none = { banner: null, logo: null, backdrop: null };
    const size = { width: 750, height: 246 };
    const design = {
      ...DEFAULT_DESIGN,
      stamp: { ...DEFAULT_DESIGN.stamp, shape: "cup" as const, icon: "none" as const, effect: "sticker" as const },
      banner: { kind: "gradient" as const, from: "#F6EBDD", via: "#FFFFFF", to: "#E8D9C5", angle: 135, style: "radial" as const },
    };
    const plain = await renderStripPng(design, state, none, size);
    const decorated = await renderStripPng({ ...design, decor: { id: "photo-cafe", opacity: 1 } }, state, none, size);
    expect(imageInfo(decorated)).toMatchObject(size);
    expect(decorated.equals(plain)).toBe(false); // le décor est bien posé
    if (process.env.FP_KEEP_PNG) writeFileSync(join(tmpdir(), "fp-strip-decor.png"), decorated);
    for (const id of ["gentleman", "snack-pop", "tasse", "pizza-vichy"]) {
      expect(imageInfo(await renderStripPng(template(id), state, none, { width: 375, height: 123 })), id).toMatchObject({ width: 375, height: 123 });
    }
  }, 60_000);

  it("programme à points : barre de progression", async () => {
    const png = await renderStripPng(DEFAULT_DESIGN, { type: "points", balance: 120, goal: 200 }, { banner: null, logo: null, backdrop: null }, { width: 375, height: 123 });
    expect(imageInfo(png)).toMatchObject({ width: 375, height: 123 });
  }, 30_000);
});

describe("renderLogoPng", () => {
  it("logo Apple 480 × 150 et logo Google carré", async () => {
    const logo = { contentType: "image/png", bytes: libraryFile("/card-library/stamps/pizza.png"), width: 256, height: 256 };
    expect(imageInfo(await renderLogoPng(logo, { width: 480, height: 150 }, { background: null, align: "left", padding: 0 }))).toMatchObject({ width: 480, height: 150 });
    expect(imageInfo(await renderLogoPng(logo, { width: 660, height: 660 }, { background: "#B71C1C", align: "center", padding: 96 }))).toMatchObject({ width: 660, height: 660 });
  }, 30_000);
});
