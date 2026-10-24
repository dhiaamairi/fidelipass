// Design des cartes côté API : images envoyées par le patron (format réel, poids, dimensions,
// isolation), design v2 du programme, rafraîchissement des cartes installées et images Wallet.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as uploadRoute } from "@/app/api/v1/dashboard/media/route";
import { GET as getProgram, PATCH as patchProgram } from "@/app/api/v1/dashboard/program/route";
import { GET as getMerchant } from "@/app/api/v1/public/merchants/[slug]/route";
import { GET as mediaRoute } from "@/app/api/v1/public/merchants/[slug]/media/[id]/route";
import { GET as logoRoute } from "@/app/api/v1/public/merchants/[slug]/wallet/logo/route";
import { GET as stripRoute } from "@/app/api/v1/public/merchants/[slug]/wallet/strip/route";
import { DEFAULT_DESIGN, designHash, type CardDesign } from "@/lib/card-design/schema";
import { auditLogs, cards, customers, media, merchants, outboxEvents, programs } from "@/lib/db/schema";
import { walletLogoVersion } from "@/lib/wallet/logo-url";
import { imageInfo } from "@/lib/media/image-info";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { owner } = vi.hoisted(() => ({ owner: { user: null as { id: string; email: string | null } | null } }));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  resolveOwnerSession: async () => ({ user: owner.user, setCookies: [] }),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: vi.fn(),
}));

setupTestDatabase();

const libraryFile = (path: string) => readFileSync(join(process.cwd(), "public", path));
const LOGO = libraryFile("/card-library/stamps/cafe.png"); // PNG 256 × 256
const BANNER = libraryFile("/card-library/banners/cafe.jpg"); // JPEG 1125 × 369

// PNG factice : seuls la signature et l'en-tête IHDR comptent pour la lecture des dimensions.
function fakePng(width: number, height: number, totalBytes = 64): Buffer {
  const bytes = Buffer.alloc(totalBytes);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "latin1");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

let f: LoyaltyFixture;

beforeEach(async () => {
  vi.stubEnv("APP_URL", "https://fidelipass.test");
  vi.spyOn(console, "info").mockImplementation(() => {});
  f = await createLoyaltyFixture();
  await loginAs(f.merchantId);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function loginAs(merchantId: string) {
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
}

type Kind = "logo" | "banner" | "backdrop";
const upload = (kind: Kind, bytes: Buffer) => call(uploadRoute, { method: "POST", body: { kind, data: bytes.toString("base64") } });

async function uploaded(kind: Kind, bytes: Buffer): Promise<string> {
  const res = await upload(kind, bytes);
  expect(res.status).toBe(200);
  return String(res.body.id);
}

const designWith = (changes: Partial<CardDesign>): CardDesign => ({ ...DEFAULT_DESIGN, ...changes });
const saveDesign = (design: CardDesign) => call(patchProgram, { method: "PATCH", body: { design } });
const fieldPath = (res: { body: Record<string, unknown> }) => (res.body.error as { fields?: { path: string }[] }).fields?.[0]?.path;

describe("envoi d'images", () => {
  it("logo PNG et bannière JPEG : format lu dans les octets, dimensions et empreinte enregistrées, audit", async () => {
    const logo = await upload("logo", LOGO);
    expect(logo.body).toMatchObject({ kind: "logo", width: 256, height: 256 });
    const banner = await upload("banner", BANNER);
    expect(banner.body).toMatchObject({ kind: "banner", width: 1125, height: 369 });
    const rows = await superDb.select().from(media).where(eq(media.merchantId, f.merchantId));
    expect(rows.map((r) => [r.kind, r.contentType]).sort()).toEqual([
      ["banner", "image/jpeg"],
      ["logo", "image/png"],
    ]);
    expect(rows.find((r) => r.kind === "logo")?.bytes.equals(LOGO)).toBe(true);
    expect(await superDb.select().from(auditLogs).where(eq(auditLogs.action, "media.upload"))).toHaveLength(2);
  });

  it("refus : autre format, trop petit, mauvais cadrage, trop lourd, base64 invalide", async () => {
    const refused = async (kind: Kind, bytes: Buffer) => {
      const res = await upload(kind, bytes);
      expect(res.status).toBe(400);
      return (res.body.error as { fields: { message: string }[] }).fields[0]?.message;
    };
    expect(await refused("logo", Buffer.from("GIF89a-pas-une-image-acceptée"))).toBe("Image PNG ou JPEG attendue");
    expect(await refused("logo", fakePng(32, 32))).toContain("trop petit");
    expect(await refused("banner", fakePng(1125, 600))).toContain("3:1");
    expect(await refused("banner", fakePng(3000, 1000))).toContain("trop grande");
    expect(await refused("banner", LOGO)).toContain("trop petite");
    expect(await refused("logo", fakePng(512, 512, 600 * 1024))).toContain("trop lourde");
    expect(await refused("backdrop", BANNER)).toContain("trop petite");
    expect(await refused("backdrop", fakePng(1125, 1125))).toContain("portrait");
    expect(await refused("backdrop", fakePng(2000, 3000))).toContain("trop grande");
    expect((await call(uploadRoute, { method: "POST", body: { kind: "logo", data: "pas du base64 !" } })).status).toBe(400);
    expect(await superDb.select().from(media)).toHaveLength(0);
  });

  it("photo de fond de la carte : portrait 2:3", async () => {
    const res = await upload("backdrop", fakePng(1080, 1620));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kind: "backdrop", width: 1080, height: 1620 });
  });

  it("sans session patron : 401, rien n'est enregistré", async () => {
    owner.user = null;
    expect((await upload("logo", LOGO)).status).toBe(401);
    expect(await superDb.select().from(media)).toHaveLength(0);
  });
});

describe("lecture publique d'une image", () => {
  it("octets d'origine, type réel, cache d'un an et ETag", async () => {
    const id = await uploaded("banner", BANNER);
    const res = await mediaRoute(new Request("http://localhost/"), { params: Promise.resolve({ slug: f.slug, id }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(res.headers.get("etag")).toMatch(/^"[0-9a-f]{64}"$/);
    expect(Buffer.from(await res.arrayBuffer()).equals(BANNER)).toBe(true);
  });

  it("l'image d'un commerce ne se lit pas sous l'adresse d'un autre (RLS) ; image inconnue → 404", async () => {
    const id = await uploaded("logo", LOGO);
    const other = await createLoyaltyFixture();
    const read = (slug: string, mediaId: string) => mediaRoute(new Request("http://localhost/"), { params: Promise.resolve({ slug, id: mediaId }) });
    expect((await read(other.slug, id)).status).toBe(404);
    expect((await read(f.slug, "11111111-1111-4111-8111-111111111111")).status).toBe(404);
    expect((await read("commerce-inconnu", id)).status).toBe(404);
  });
});

describe("design v2 du programme", () => {
  it("GET renvoie toujours un design complet, même stocké à l'ancien format", async () => {
    await superDb.update(programs).set({ design: { bg: "#112233" } }).where(eq(programs.id, f.programId));
    const res = await call(getProgram);
    expect(res.body.design).toMatchObject({ version: 2, colors: { background: "#112233" }, stamp: { shape: "circle", iconColor: "#112233" } });
  });

  it("PATCH avec le logo et la bannière du commerce : enregistré, visible sur la page publique", async () => {
    const logoId = await uploaded("logo", LOGO);
    const bannerId = await uploaded("banner", BANNER);
    const design = designWith({ banner: { kind: "image", mediaId: bannerId, dim: 0.3 }, logo: { mediaId: logoId, showName: false } });
    const res = await saveDesign(design);
    expect(res.status).toBe(200);
    expect(res.body.design).toEqual(design);
    const page = await call(getMerchant, { params: { slug: f.slug } });
    expect(page.body).toMatchObject({
      logoUrl: `/api/v1/public/merchants/${f.slug}/media/${logoId}`,
      program: { design, bannerUrl: `/api/v1/public/merchants/${f.slug}/media/${bannerId}` },
    });
  });

  it("PATCH avec une photo de fond, une police et une disposition : enregistré, visible sur la page publique", async () => {
    const backdropId = await uploaded("backdrop", fakePng(1080, 1620));
    const design = designWith({
      backdrop: { kind: "image", mediaId: backdropId, dim: 0.35, blur: true },
      font: "elegant",
      layout: { ...DEFAULT_DESIGN.layout, rows: "3", header: "center", qrSize: "large", order: "fields-first" },
    });
    const res = await saveDesign(design);
    expect(res.status).toBe(200);
    expect(res.body.design).toEqual(design);
    const page = await call(getMerchant, { params: { slug: f.slug } });
    expect(page.body).toMatchObject({ program: { design, backdropUrl: `/api/v1/public/merchants/${f.slug}/media/${backdropId}` } });
    // Une bannière 3:1 n'est pas une photo de fond.
    const bannerId = await uploaded("banner", BANNER);
    const wrong = await saveDesign(designWith({ backdrop: { kind: "image", mediaId: bannerId, dim: 0, blur: false } }));
    expect(wrong.status).toBe(400);
    expect(fieldPath(wrong)).toBe("design.backdrop.mediaId");
  });

  it("image d'un autre commerce, ou logo utilisé comme bannière → 400 sur le bon champ", async () => {
    const other = await createLoyaltyFixture();
    await loginAs(other.merchantId);
    const foreignLogo = await uploaded("logo", LOGO);
    await loginAs(f.merchantId);
    const res = await saveDesign(designWith({ logo: { mediaId: foreignLogo, showName: true } }));
    expect(res.status).toBe(400);
    expect(fieldPath(res)).toBe("design.logo.mediaId");

    const myLogo = await uploaded("logo", LOGO);
    const wrongKind = await saveDesign(designWith({ banner: { kind: "image", mediaId: myLogo, dim: 0 } }));
    expect(fieldPath(wrongKind)).toBe("design.banner.mediaId");
  });

  it("design invalide (ancien format, couleur, icône inconnue) → 400", async () => {
    expect((await call(patchProgram, { method: "PATCH", body: { design: { bg: "#112233" } } })).status).toBe(400);
    expect((await saveDesign(designWith({ colors: { ...DEFAULT_DESIGN.colors, text: "blanc" } }))).status).toBe(400);
    expect((await saveDesign({ ...DEFAULT_DESIGN, stamp: { ...DEFAULT_DESIGN.stamp, icon: "licorne" as "check" } })).status).toBe(400);
  });

  it("changer le design rafraîchit les cartes installées : date avancée et événements wallet.refresh", async () => {
    const [former] = await superDb
      .insert(customers)
      .values({ merchantId: f.merchantId, firstName: "Client supprimé", phoneE164: "deleted:test" })
      .returning({ id: customers.id });
    const expired = await superDb
      .insert(cards)
      .values({ merchantId: f.merchantId, programId: f.programId, customerId: former!.id, qrToken: "jeton-carte-expiree-0001", goal: 10, status: "expired" })
      .returning({ id: cards.id, updatedAt: cards.updatedAt });
    const [before] = await superDb.select({ updatedAt: cards.updatedAt }).from(cards).where(eq(cards.id, f.cardId));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect((await saveDesign(designWith({ balanceLabel: "COUPES" }))).status).toBe(200);

    const [after] = await superDb.select({ updatedAt: cards.updatedAt }).from(cards).where(eq(cards.id, f.cardId));
    expect(after!.updatedAt.getTime()).toBeGreaterThan(before!.updatedAt.getTime());
    const [expiredAfter] = await superDb.select({ updatedAt: cards.updatedAt }).from(cards).where(eq(cards.id, expired[0]!.id));
    expect(expiredAfter?.updatedAt.getTime()).toBe(expired[0]!.updatedAt.getTime()); // carte expirée laissée telle quelle
    const refresh = await superDb.select().from(outboxEvents).where(and(eq(outboxEvents.merchantId, f.merchantId), eq(outboxEvents.kind, "wallet.refresh")));
    expect(refresh.map((e) => e.payload)).toEqual([{ cardIds: [f.cardId] }]);
    expect(await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "wallet.google.class"))).toHaveLength(1);
  });

  it("changer seulement l'objectif ne redessine pas les cartes en cours (objectif figé)", async () => {
    expect((await call(patchProgram, { method: "PATCH", body: { goal: 8 } })).status).toBe(200);
    expect(await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "wallet.refresh"))).toHaveLength(0);
  });
});

describe("images Wallet publiques", () => {
  const strip = (query: string, slug = f.slug) =>
    stripRoute(new Request(`http://localhost/x?${query}`), { params: Promise.resolve({ slug }) });

  it("bannière Google : PNG 1032 × 338, cachée longtemps si la version est celle du design actuel", async () => {
    const version = designHash(DEFAULT_DESIGN);
    const res = await strip(`b=3&g=10&v=${version}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(imageInfo(Buffer.from(await res.arrayBuffer()))).toMatchObject({ width: 1032, height: 338 });

    const stale = await strip("b=3&g=10&v=00000000");
    expect(stale.headers.get("cache-control")).toBe("public, max-age=60");
  }, 30_000);

  it("paramètres invalides → 400 ; commerce inconnu → 404", async () => {
    expect((await strip("b=-1&g=10&v=00000000")).status).toBe(400);
    expect((await strip("b=1&g=0&v=00000000")).status).toBe(400);
    expect((await strip("b=1&g=10&v=pas-hexa")).status).toBe(400);
    expect((await strip("b=1&g=10&v=00000000", "commerce-inconnu")).status).toBe(404);
  });

  it("logo Google : initiale du commerce sans logo envoyé, le logo envoyé ensuite ; PNG carré 660 × 660", async () => {
    const logo = (v: string, slug = f.slug) => logoRoute(new Request(`http://localhost/x?v=${v}`), { params: Promise.resolve({ slug }) });
    const initial = await logo(walletLogoVersion(DEFAULT_DESIGN, "Comptoir Test"));
    expect(initial.status).toBe(200);
    expect(initial.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const initialPng = Buffer.from(await initial.arrayBuffer());
    expect(imageInfo(initialPng)).toMatchObject({ width: 660, height: 660 });

    const design = designWith({ logo: { mediaId: await uploaded("logo", LOGO), showName: true } });
    await saveDesign(design);
    const res = await logo(designHash(design));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    const png = Buffer.from(await res.arrayBuffer());
    expect(imageInfo(png)).toMatchObject({ width: 660, height: 660 });
    expect(png.equals(initialPng)).toBe(false);
    expect((await logo("00000000", "commerce-inconnu")).status).toBe(404);
  }, 30_000);
});
