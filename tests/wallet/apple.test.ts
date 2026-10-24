// Apple Wallet (SPEC §6.3, §8.1) : .pkpass, web service Apple, APNs, branchement à l'outbox.
import { createHash, generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import http2 from "node:http2";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as publicApplePass } from "@/app/api/v1/public/cards/[id]/apple/route";
import { GET as listRegistrations } from "@/app/api/wallet/apple/v1/devices/[deviceLibraryId]/registrations/[passTypeId]/route";
import {
  DELETE as unregister,
  POST as register,
} from "@/app/api/wallet/apple/v1/devices/[deviceLibraryId]/registrations/[passTypeId]/[serial]/route";
import { POST as appleLog } from "@/app/api/wallet/apple/v1/log/route";
import { GET as getPass } from "@/app/api/wallet/apple/v1/passes/[passTypeId]/[serial]/route";
import { signCustomerToken } from "@/lib/auth/customer";
import { DEFAULT_DESIGN, type CardDesign } from "@/lib/card-design/schema";
import { cards, media, outboxEvents, programs, stores, walletRegistrations } from "@/lib/db/schema";
import { imageInfo } from "@/lib/media/image-info";
import { earn } from "@/lib/loyalty/transactions";
import { dispatchOutbox } from "@/lib/outbox/dispatch";
import { eraseCustomer } from "@/lib/privacy/erase";
import type { ApnsTransport } from "@/lib/wallet/apns";
import { pushAppleUpdate } from "@/lib/wallet/apple-updates";
import { TEST_SIGNER_CERT, TEST_SIGNER_KEY, TEST_WWDR_CERT } from "../fixtures/apple-test-certs";
import { superDb, setupTestDatabase } from "../helpers/db";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";
import { readStoredZip } from "../helpers/zip";

// L'outbox ne doit jamais joindre le vrai APNs pendant les tests : transport simulé.
const { apnsCalls, apnsStatus } = vi.hoisted(() => ({
  apnsCalls: [] as string[][],
  apnsStatus: { value: 200 },
}));
vi.mock("@/lib/wallet/apns", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/wallet/apns")>()),
  createApnsTransport: (options?: { host?: string }) => {
    if (options?.host) return importOriginal<typeof import("@/lib/wallet/apns")>().then((m) => m.createApnsTransport(options));
    return async (tokens: string[]) => {
      apnsCalls.push(tokens);
      return tokens.map((pushToken) => ({ pushToken, status: apnsStatus.value }));
    };
  },
}));

setupTestDatabase();

const PASS_TYPE = "pass.fr.fidelipass.test";
const PUSH_TOKEN = "a".repeat(64);
let f: LoyaltyFixture;

beforeEach(async () => {
  apnsCalls.length = 0;
  apnsStatus.value = 200;
  vi.stubEnv("APPLE_PASS_TYPE_ID", PASS_TYPE);
  vi.stubEnv("APPLE_TEAM_ID", "TEAM123456");
  vi.stubEnv("APP_URL", "https://fidelipass.test");
  vi.stubEnv("APPLE_WWDR_CERT", TEST_WWDR_CERT);
  vi.stubEnv("APPLE_PASS_CERT", TEST_SIGNER_CERT);
  vi.stubEnv("APPLE_PASS_KEY", TEST_SIGNER_KEY.replace(/\r?\n/g, "\\n")); // format « une ligne » des variables Vercel
  vi.spyOn(console, "info").mockImplementation(() => {});
  f = await createLoyaltyFixture({ balance: 1 });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const auth = (token = f.appleAuthToken) => ({ authorization: `ApplePass ${token}` });
const libraryFile = (path: string) => readFileSync(join(process.cwd(), "public", path));

async function passJson(buffer: Buffer): Promise<Record<string, unknown>> {
  const files = readStoredZip(buffer);
  return JSON.parse(String(files.get("pass.json")));
}

async function fetchPass(headers: Record<string, string> = auth()) {
  const request = new Request(`http://localhost/api/wallet/apple/v1/passes/${PASS_TYPE}/${f.appleSerial}`, { headers });
  return getPass(request, { params: Promise.resolve({ passTypeId: PASS_TYPE, serial: f.appleSerial }) });
}

async function registerDevice(headers: Record<string, string> = auth(), body: unknown = { pushToken: PUSH_TOKEN }, device = "iphone1") {
  const request = new Request("http://localhost/", { method: "POST", headers, body: JSON.stringify(body) });
  return register(request, { params: Promise.resolve({ deviceLibraryId: device, passTypeId: PASS_TYPE, serial: f.appleSerial }) });
}

describe("carte .pkpass", () => {
  it("contient pass.json, manifeste, signature et icônes, avec les champs de SPEC §8.1", async () => {
    const res = await fetchPass();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/vnd.apple.pkpass");
    const buffer = Buffer.from(await res.arrayBuffer());
    const files = readStoredZip(buffer);
    expect([...files.keys()]).toEqual(
      expect.arrayContaining(["pass.json", "manifest.json", "signature", "icon.png", "logo.png", "strip.png", "strip@2x.png", "strip@3x.png"]),
    );
    expect(imageInfo(files.get("strip@2x.png") ?? Buffer.alloc(0))).toMatchObject({ width: 750, height: 246 });
    expect(files.get("signature")?.length).toBeGreaterThan(100);
    const manifest = JSON.parse(String(files.get("manifest.json"))) as Record<string, string>;
    expect(manifest["pass.json"]).toBe(createHash("sha1").update(files.get("pass.json") ?? "").digest("hex"));

    const pass = await passJson(buffer);
    expect(pass).toMatchObject({
      formatVersion: 1,
      passTypeIdentifier: PASS_TYPE,
      teamIdentifier: "TEAM123456",
      serialNumber: f.appleSerial,
      authenticationToken: f.appleAuthToken,
      webServiceURL: "https://fidelipass.test/api/wallet/apple",
      organizationName: "Comptoir Test",
      backgroundColor: "rgb(31, 58, 95)",
      barcodes: [{ message: `fp:${f.cardToken}`, format: "PKBarcodeFormatQR" }],
      logoText: "Comptoir Test",
      storeCard: {
        // Compteur en haut à droite : le bandeau (strip) montre les tampons, sans texte par-dessus.
        headerFields: [{ key: "balance", label: "TAMPONS", value: "1 / 10", changeMessage: "Votre carte : %@" }],
        secondaryFields: [
          { key: "field1", label: "PRÉNOM", value: "Karim" },
          { key: "field2", label: "RÉCOMPENSE", value: "Coupe offerte", textAlignment: "PKTextAlignmentRight" },
        ],
      },
    });
    expect((pass.storeCard as { primaryFields?: unknown[] }).primaryFields ?? []).toEqual([]);
    const backKeys = (pass.storeCard as { backFields: { key: string }[] }).backFields.map((b) => b.key);
    expect(backKeys).toEqual(["rules", "news", "address"]);
    expect(pass.voided).toBe(false);
  });

  it("couleurs du programme et emplacements de la boutique", async () => {
    await superDb.update(programs).set({ design: { bg: "#FF0000" } }).where(eq(programs.id, f.programId));
    await superDb.update(stores).set({ lat: 48.8566, lng: 2.3522, address: "1 rue de Rivoli" }).where(eq(stores.id, f.storeId));
    const pass = await passJson(Buffer.from(await (await fetchPass()).arrayBuffer()));
    expect(pass.backgroundColor).toBe("rgb(255, 0, 0)");
    expect(pass.locations).toEqual([expect.objectContaining({ latitude: 48.8566, longitude: 2.3522 })]);
  });

  it("design du patron : couleurs, libellés, champs choisis, logo envoyé et bandeau photo", async () => {
    const [logo] = await superDb
      .insert(media)
      .values({ merchantId: f.merchantId, kind: "logo", contentType: "image/png", width: 256, height: 256, bytes: libraryFile("/card-library/stamps/cafe.png"), sha256: "0".repeat(64) })
      .returning({ id: media.id });
    const design: CardDesign = {
      ...DEFAULT_DESIGN,
      colors: { background: "#7A1F1F", text: "#FFF8E7", label: "#F2C14E" },
      banner: { kind: "library", id: "sushi", dim: 0.3 },
      logo: { mediaId: logo!.id, showName: false },
      balanceLabel: "Coupes",
      fields: [
        { kind: "remaining", label: "", value: "" },
        { kind: "remaining", label: "Encore", value: "" }, // deux fois le même contenu : identifiants distincts
        { kind: "custom", label: "Instagram", value: "@barbier" },
        { kind: "firstName", label: "", value: "" },
      ],
      rulesText: "Une coupe offerte toutes les 10 coupes.",
    };
    await superDb.update(programs).set({ design }).where(eq(programs.id, f.programId));
    const files = readStoredZip(Buffer.from(await (await fetchPass()).arrayBuffer()));
    const pass = JSON.parse(String(files.get("pass.json"))) as Record<string, unknown>;
    expect(pass).toMatchObject({ backgroundColor: "rgb(122, 31, 31)", foregroundColor: "rgb(255, 248, 231)", labelColor: "rgb(242, 193, 78)" });
    expect(pass).not.toHaveProperty("logoText"); // le logo contient déjà le nom
    const storeCard = pass.storeCard as { headerFields: unknown[]; secondaryFields: unknown[]; auxiliaryFields: unknown[]; backFields: { key: string; value: string }[] };
    expect(storeCard.headerFields).toEqual([expect.objectContaining({ label: "COUPES", value: "1 / 10" })]);
    expect(storeCard.secondaryFields).toEqual([
      { key: "field1", label: "AVANT LA RÉCOMPENSE", value: "9 tampons" },
      { key: "field2", label: "ENCORE", value: "9 tampons", textAlignment: "PKTextAlignmentRight" },
    ]);
    // Champs 3 et 4 : auxiliaires (une carte magasin en montre quatre au plus).
    expect(storeCard.auxiliaryFields).toEqual([
      { key: "field3", label: "INSTAGRAM", value: "@barbier" },
      { key: "field4", label: "PRÉNOM", value: expect.any(String), textAlignment: "PKTextAlignmentRight" },
    ]);
    expect(storeCard.backFields.find((b) => b.key === "rules")?.value).toBe("Une coupe offerte toutes les 10 coupes.");
    expect(imageInfo(files.get("logo@2x.png") ?? Buffer.alloc(0))).toMatchObject({ width: 320, height: 100 });
    expect(imageInfo(files.get("strip@2x.png") ?? Buffer.alloc(0))).toMatchObject({ width: 750, height: 246 });
    expect(files.has("strip@3x.png")).toBe(false); // photo trop lourde en @3x : l'iPhone prend le @2x
  }, 30_000);

  it("carte expirée (client anonymisé) : voided", async () => {
    await superDb.update(cards).set({ status: "expired" }).where(eq(cards.id, f.cardId));
    expect((await passJson(Buffer.from(await (await fetchPass()).arrayBuffer()))).voided).toBe(true);
  });

  it("NFC (lecteur Apple VAS) : seulement avec la clé du lecteur, même contenu que le QR, jamais sur une carte expirée", async () => {
    const pass = async () => passJson(Buffer.from(await (await fetchPass()).arrayBuffer()));
    expect(await pass()).not.toHaveProperty("nfc"); // sans certificat NFC d'Apple : carte sans NFC
    const readerKey = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).publicKey.export({ type: "spki", format: "der" }).toString("base64");
    vi.stubEnv("APPLE_NFC_PUBLIC_KEY", `${readerKey.slice(0, 40)}\n${readerKey.slice(40)}`); // retour à la ligne collé par erreur : ignoré
    expect((await pass()).nfc).toEqual({ message: `fp:${f.cardToken}`, encryptionPublicKey: readerKey });
    await superDb.update(cards).set({ status: "expired" }).where(eq(cards.id, f.cardId));
    expect(await pass()).not.toHaveProperty("nfc");
  });
});

describe("web service Apple", () => {
  it("enregistrement : 401 mauvais jeton, 400 jeton de push invalide, 201 puis 200", async () => {
    expect((await registerDevice(auth("mauvais-jeton-de-carte-0000000000"))).status).toBe(401);
    expect((await registerDevice({})).status).toBe(401);
    expect((await registerDevice(auth(), { pushToken: "pas-hexa" })).status).toBe(400);
    expect((await registerDevice()).status).toBe(201);
    expect((await registerDevice(auth(), { pushToken: "b".repeat(64) })).status).toBe(200);
    const [row] = await superDb.select().from(walletRegistrations);
    expect(row).toMatchObject({ deviceLibraryId: "iphone1", cardId: f.cardId, merchantId: f.merchantId, pushToken: "b".repeat(64) });
  });

  it("mauvais type de carte → 401", async () => {
    const request = new Request("http://localhost/", { method: "POST", headers: auth(), body: JSON.stringify({ pushToken: PUSH_TOKEN }) });
    const res = await register(request, {
      params: Promise.resolve({ deviceLibraryId: "iphone1", passTypeId: "pass.autre.type", serial: f.appleSerial }),
    });
    expect(res.status).toBe(401);
  });

  it("liste des cartes modifiées : 200 avec étiquette, puis 204 avec cette étiquette", async () => {
    await registerDevice();
    const list = (since?: string) =>
      listRegistrations(
        new Request(`http://localhost/x${since ? `?passesUpdatedSince=${since}` : ""}`),
        { params: Promise.resolve({ deviceLibraryId: "iphone1", passTypeId: PASS_TYPE }) },
      );
    const first = await list();
    expect(first.status).toBe(200);
    const body = (await first.json()) as { serialNumbers: string[]; lastUpdated: string };
    expect(body.serialNumbers).toEqual([f.appleSerial]);
    expect((await list(body.lastUpdated)).status).toBe(204);

    await earn(f.actor(), { cardToken: f.cardToken, method: "scan" }); // la carte change
    expect((await list(body.lastUpdated)).status).toBe(200);
  });

  it("dernière version : Last-Modified, 304 si inchangée, 200 avec le nouveau solde sinon", async () => {
    const first = await fetchPass();
    const lastModified = first.headers.get("last-modified") ?? "";
    expect(lastModified).toMatch(/GMT$/);
    expect((await fetchPass({ ...auth(), "if-modified-since": lastModified })).status).toBe(304);
    expect((await fetchPass(auth("faux-jeton-faux-jeton-faux-jeton"))).status).toBe(401);

    await superDb.update(cards).set({ updatedAt: new Date(Date.now() + 5000), balance: 4 }).where(eq(cards.id, f.cardId));
    const updated = await fetchPass({ ...auth(), "if-modified-since": lastModified });
    expect(updated.status).toBe(200);
    const pass = await passJson(Buffer.from(await updated.arrayBuffer()));
    expect((pass.storeCard as { headerFields: { value: string }[] }).headerFields[0]?.value).toBe("4 / 10");
  });

  it("désinscription et journal", async () => {
    await registerDevice();
    const res = await unregister(new Request("http://localhost/", { method: "DELETE", headers: auth() }), {
      params: Promise.resolve({ deviceLibraryId: "iphone1", passTypeId: PASS_TYPE, serial: f.appleSerial }),
    });
    expect(res.status).toBe(200);
    expect(await superDb.select().from(walletRegistrations)).toHaveLength(0);

    const log = await appleLog(
      new Request("http://localhost/", { method: "POST", body: JSON.stringify({ logs: ["Erreur pour +33612345678"] }) }),
      { params: Promise.resolve({}) },
    );
    expect(log.status).toBe(200);
  });
});

describe("téléchargement par le client", () => {
  it("sa carte avec le cookie ; la carte d'un autre → 404", async () => {
    const cookie = `fp_customer=${await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId })}`;
    const call = (id: string) =>
      publicApplePass(new Request("http://localhost/", { headers: { cookie } }), { params: Promise.resolve({ id }) });
    const res = await call(f.cardId);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain(".pkpass");
    const other = await createLoyaltyFixture();
    expect((await call(other.cardId)).status).toBe(404);
  });

  it("sans certificats : 503 WALLET_UNAVAILABLE plutôt qu'une erreur 500", async () => {
    vi.stubEnv("APPLE_PASS_CERT", "");
    const cookie = `fp_customer=${await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId })}`;
    const res = await publicApplePass(new Request("http://localhost/", { headers: { cookie } }), { params: Promise.resolve({ id: f.cardId }) });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: { code: "WALLET_UNAVAILABLE" } });
  });
});

describe("APNs", () => {
  async function addRegistrations(...tokens: string[]) {
    await superDb.insert(walletRegistrations).values(
      tokens.map((pushToken, i) => ({ deviceLibraryId: `iphone${i}`, cardId: f.cardId, merchantId: f.merchantId, pushToken })),
    );
  }
  const fake = (statuses: Record<string, number>): ApnsTransport => async (tokens) =>
    tokens.map((pushToken) => ({ pushToken, status: statuses[pushToken] ?? 200 }));

  it("410 : l'enregistrement est supprimé, les autres restent", async () => {
    await addRegistrations("a".repeat(64), "b".repeat(64));
    expect(await pushAppleUpdate(f.merchantId, f.cardId, {}, fake({ ["b".repeat(64)]: 410 }))).toEqual({ sent: 1, removed: 1 });
    expect((await superDb.select().from(walletRegistrations)).map((r) => r.pushToken)).toEqual(["a".repeat(64)]);
  });

  it("autre échec : erreur levée (l'outbox réessaiera), les 410 sont quand même nettoyés", async () => {
    await addRegistrations("a".repeat(64), "b".repeat(64));
    await expect(pushAppleUpdate(f.merchantId, f.cardId, {}, fake({ ["a".repeat(64)]: 500, ["b".repeat(64)]: 410 }))).rejects.toThrow(
      "APNs",
    );
    expect(await superDb.select().from(walletRegistrations)).toHaveLength(1);
  });

  it("carte expirée : tous les enregistrements supprimés après le signal", async () => {
    await addRegistrations("a".repeat(64), "b".repeat(64));
    expect(await pushAppleUpdate(f.merchantId, f.cardId, { removeRegistrationsAfter: true }, fake({}))).toEqual({ sent: 2, removed: 2 });
  });

  it("aucun iPhone abonné : rien n'est envoyé", async () => {
    const transport = vi.fn<ApnsTransport>(async () => []);
    expect(await pushAppleUpdate(f.merchantId, f.cardId, {}, transport)).toEqual({ sent: 0, removed: 0 });
    expect(transport).not.toHaveBeenCalled();
  });

  it("transport HTTP/2 réel contre un serveur local : chemin, apns-topic, corps vide", async () => {
    const seen: { path: string; topic: string; body: string }[] = [];
    const server = http2.createServer();
    server.on("stream", (stream, headers) => {
      let body = "";
      stream.on("data", (chunk: Buffer) => (body += chunk.toString()));
      stream.on("end", () => {
        seen.push({ path: String(headers[":path"]), topic: String(headers["apns-topic"]), body });
        stream.respond({ ":status": String(headers[":path"]).endsWith("b".repeat(64)) ? 410 : 200 });
        stream.end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    try {
      const { createApnsTransport } = await vi.importActual<typeof import("@/lib/wallet/apns")>("@/lib/wallet/apns");
      const results = await createApnsTransport({ host: `http://localhost:${port}` })(["a".repeat(64), "b".repeat(64)]);
      expect(results).toEqual([
        { pushToken: "a".repeat(64), status: 200 },
        { pushToken: "b".repeat(64), status: 410 },
      ]);
      expect(seen).toContainEqual({ path: `/3/device/${"a".repeat(64)}`, topic: PASS_TYPE, body: "{}" });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe("branchement à l'outbox", () => {
  it("un tampon prévient les iPhone abonnés", async () => {
    await registerDevice();
    await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
    expect(await dispatchOutbox()).toMatchObject({ done: 1 });
    expect(apnsCalls).toEqual([[PUSH_TOKEN]]);
  });

  it("design changé : chaque iPhone abonné recharge la carte (wallet.refresh)", async () => {
    await registerDevice();
    await superDb.insert(outboxEvents).values({ merchantId: f.merchantId, kind: "wallet.refresh", payload: { cardIds: [f.cardId] } });
    expect(await dispatchOutbox()).toMatchObject({ done: 1 });
    expect(apnsCalls).toEqual([[PUSH_TOKEN]]);
  });

  it("anonymisation : signal d'expiration puis suppression des abonnements", async () => {
    await registerDevice();
    await eraseCustomer(f.merchantId, f.customerId, "system");
    expect(await dispatchOutbox()).toMatchObject({ done: 1 });
    expect(apnsCalls).toHaveLength(1);
    expect(await superDb.select().from(walletRegistrations)).toHaveLength(0);
  });

  it("APNs en panne : l'événement sera réessayé", async () => {
    await registerDevice();
    apnsStatus.value = 503;
    await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await dispatchOutbox()).toMatchObject({ retried: 1 });
  });
});
