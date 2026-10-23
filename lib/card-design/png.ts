// Images PNG des cartes Wallet, dessinées côté serveur avec next/og (inclus dans Next.js) :
// bandeau Apple (375 × 123 pt, en @1x/@2x/@3x), bannière Google (heroImage) et logos. Même dessin
// que la carte web : fond (couleur, dégradé, photo recadrée + voile), décor détouré et tampons de
// render.ts. La police et la disposition de la carte web n'y entrent pas : Apple et Google ont les
// leurs.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { createElement as h } from "react";
import type { StoredImage } from "@/lib/dashboard/media";
import { imageInfo } from "@/lib/media/image-info";
import { gradientCss, stripDecor, walletStripBackground } from "./banner";
import { stampArtPath, type StampArtId } from "./library";
import { patternTree } from "./patterns";
import { stripTree, svgToString, type CardState } from "./render";
import type { CardDesign } from "./schema";

type Size = { width: number; height: number };
type Picture = { dataUri: string; width: number; height: number };

const dataUri = (contentType: string, bytes: Buffer) => `data:${contentType};base64,${bytes.toString("base64")}`;

// Fichiers de public/card-library lus une fois par instance (quelques centaines de Ko en tout).
const publicFiles = new Map<string, Picture | null>();
function publicPicture(path: string): Picture | null {
  if (!publicFiles.has(path)) {
    try {
      const bytes = readFileSync(join(process.cwd(), "public", path));
      const info = imageInfo(bytes);
      publicFiles.set(path, info ? { dataUri: dataUri(info.contentType, bytes), width: info.width, height: info.height } : null);
    } catch {
      publicFiles.set(path, null);
    }
  }
  return publicFiles.get(path) ?? null;
}

function storedPicture(image: StoredImage | null): Picture | null {
  return image ? { dataUri: dataUri(image.contentType, image.bytes), width: image.width, height: image.height } : null;
}

// Photo qui couvre tout le cadre sans déformation (équivalent de object-fit: cover).
function cover(picture: Picture, size: Size, opacity = 1) {
  const scale = Math.max(size.width / picture.width, size.height / picture.height);
  const width = Math.ceil(picture.width * scale);
  const height = Math.ceil(picture.height * scale);
  return h("img", {
    src: picture.dataUri,
    width,
    height,
    style: { position: "absolute", left: Math.floor((size.width - width) / 2), top: Math.floor((size.height - height) / 2), width, height, opacity },
  });
}

async function toPng(element: ReturnType<typeof h>, size: Size): Promise<Buffer> {
  const response = new ImageResponse(element, { width: size.width, height: size.height });
  return Buffer.from(await response.arrayBuffer());
}

export type DesignImages = { banner: StoredImage | null; logo: StoredImage | null; backdrop: StoredImage | null };

// Bandeau Wallet : la photo de fond de la carte web y devient le bandeau (lib/card-design/banner).
export async function renderStripPng(design: CardDesign, state: CardState, images: DesignImages, size: Size): Promise<Buffer> {
  const background = walletStripBackground(design, () => "media");
  const photo =
    background.photo === "banner"
      ? storedPicture(images.banner)
      : background.photo === "backdrop"
        ? storedPicture(images.backdrop)
        : background.image
          ? publicPicture(background.image)
          : null;
  const logo = storedPicture(images.logo);
  const decor = stripDecor(design);
  const decorPicture = decor ? publicPicture(decor.image) : null;
  const stamps = svgToString(
    stripTree(design, state, { art: (id: StampArtId, variant) => publicPicture(stampArtPath(id, variant))?.dataUri ?? "", logo: logo?.dataUri ?? null }, size),
  );
  const svgLayer = (svg: string) =>
    h("img", { src: dataUri("image/svg+xml", Buffer.from(svg)), width: size.width, height: size.height, style: { position: "absolute", left: 0, top: 0 } });
  const { pattern } = background;
  const layers = [
    pattern ? svgLayer(svgToString(patternTree(pattern.id, pattern.color, pattern.strength))) : null,
    photo ? cover(photo, size) : null,
    background.dim > 0 && photo
      ? h("div", { style: { position: "absolute", left: 0, top: 0, width: size.width, height: size.height, backgroundColor: `rgba(0,0,0,${background.dim})` } })
      : null,
    decor && decorPicture ? cover(decorPicture, size, decor.opacity) : null,
    svgLayer(stamps),
  ].filter((layer) => layer !== null);
  return toPng(
    h(
      "div",
      {
        style: {
          display: "flex",
          position: "relative",
          width: size.width,
          height: size.height,
          backgroundColor: background.color,
          // satori refuse une propriété à undefined : le dégradé n'est posé que s'il existe.
          ...(background.gradient ? { backgroundImage: gradientCss(background.gradient) } : {}),
        },
      },
      ...layers,
    ),
    size,
  );
}

// Logo de repli quand le commerce n'en a pas envoyé : son initiale sur un voile de la couleur du
// texte, comme la carte web. Carré plein, que Google affiche dans un cercle.
export async function renderMonogramPng(letter: string, size: Size, colors: { background: string; text: string }): Promise<Buffer> {
  return toPng(
    h(
      "div",
      { style: { display: "flex", width: size.width, height: size.height, backgroundColor: colors.background } },
      h(
        "div",
        {
          style: {
            display: "flex",
            flexGrow: 1,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: `${colors.text}26`,
            color: colors.text,
            fontSize: Math.round(size.height * 0.46),
            // Seule la graisse normale de Geist est fournie par next/og : un contour de la même
            // couleur donne l'initiale en gras, comme sur la carte web.
            WebkitTextStroke: `${Math.round(size.height * 0.018)}px ${colors.text}`,
          },
        },
        letter,
      ),
    ),
    size,
  );
}

// Logo contenu dans le cadre, sans déformation : à gauche et transparent pour Apple (posé sur la
// carte), centré sur la couleur de la carte pour Google (affiché dans un cercle).
export async function renderLogoPng(logo: StoredImage, size: Size, options: { background: string | null; align: "left" | "center"; padding: number }): Promise<Buffer> {
  const picture = storedPicture(logo);
  if (!picture) throw new Error("logo illisible");
  const box = { width: size.width - 2 * options.padding, height: size.height - 2 * options.padding };
  const scale = Math.min(box.width / picture.width, box.height / picture.height);
  const width = Math.floor(picture.width * scale);
  const height = Math.floor(picture.height * scale);
  return toPng(
    h(
      "div",
      {
        style: {
          display: "flex",
          width: size.width,
          height: size.height,
          alignItems: "center",
          justifyContent: options.align === "left" ? "flex-start" : "center",
          padding: options.padding,
          backgroundColor: options.background ?? "transparent",
        },
      },
      h("img", { src: picture.dataUri, width, height, style: { width, height } }),
    ),
    size,
  );
}
