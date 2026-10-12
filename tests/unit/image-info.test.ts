// Format réel et dimensions d'une image, lus dans ses octets (jamais le type annoncé).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { imageInfo } from "@/lib/media/image-info";

const libraryFile = (path: string) => readFileSync(join(process.cwd(), "public", path));

describe("imageInfo", () => {
  it("PNG : dimensions de l'en-tête IHDR", () => {
    expect(imageInfo(libraryFile("/card-library/stamps/cafe.png"))).toEqual({ contentType: "image/png", width: 256, height: 256 });
  });

  it("JPEG : dimensions du marqueur SOF, après les blocs d'en-tête", () => {
    expect(imageInfo(libraryFile("/card-library/banners/cafe.jpg"))).toEqual({ contentType: "image/jpeg", width: 1125, height: 369 });
  });

  it("JPEG minimal construit à la main (APP0 puis SOF0)", () => {
    const app0 = [0xff, 0xe0, 0x00, 0x04, 0x00, 0x00];
    const sof0 = [0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0xf6, 0x02, 0xee, 0x01, 0x01, 0x11, 0x00];
    expect(imageInfo(Buffer.from([0xff, 0xd8, ...app0, ...sof0, 0xff, 0xd9]))).toEqual({ contentType: "image/jpeg", width: 750, height: 246 });
  });

  it("refuse ce qui n'est ni PNG ni JPEG, ou une image tronquée", () => {
    expect(imageInfo(Buffer.from("GIF89a\x01\x00\x01\x00", "latin1"))).toBeNull();
    expect(imageInfo(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(imageInfo(libraryFile("/card-library/stamps/cafe.png").subarray(0, 20))).toBeNull();
    expect(imageInfo(Buffer.from([0xff, 0xd8, 0xff, 0xda, 0x00, 0x08, 0, 0, 0, 0, 0, 0]))).toBeNull(); // données avant toute dimension
    expect(imageInfo(Buffer.alloc(0))).toBeNull();
  });
});
