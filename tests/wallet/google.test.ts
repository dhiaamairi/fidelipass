// Google Wallet (SPEC §7.3, §7.4, §8.2) — API Google simulée : aucun appel réseau.
import { generateKeyPairSync } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { importSPKI, jwtVerify } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as googleRoute } from "@/app/api/v1/public/cards/[id]/google/route";
import { signCustomerToken } from "@/lib/auth/customer";
import { DEFAULT_DESIGN, designHash } from "@/lib/card-design/schema";
import { cards, customers, media, merchants, notificationQuota, outboxEvents, programs, stores } from "@/lib/db/schema";
import { enrollFromPublicPage } from "@/lib/loyalty/enroll";
import { earn, redeem } from "@/lib/loyalty/transactions";
import { dispatchOutbox } from "@/lib/outbox/dispatch";
import { PermanentOutboxError } from "@/lib/outbox/errors";
import { seedDemo } from "@/scripts/seed/demo";
import {
  buildLoyaltyClass,
  buildLoyaltyObject,
  googleClassId,
  googleObjectId,
  googleSaveUrl,
  loadGoogleCardData,
} from "@/lib/wallet/google";
import type { GoogleWalletRequest } from "@/lib/wallet/google-http";
import { createGoogleCard, updateGoogleCard, welcomeGoogleCard } from "@/lib/wallet/google-updates";
import { walletLogoVersion } from "@/lib/wallet/logo-url";
import { withMerchant } from "@/lib/db/tenant";
import { superDb, setupTestDatabase } from "../helpers/db";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { google } = vi.hoisted(() => ({
  google: {
    requests: [] as GoogleWalletRequest[],
    respond: (() => 200) as (request: GoogleWalletRequest) => number,
  },
}));
vi.mock("@/lib/wallet/google-http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/wallet/google-http")>()),
  createGoogleWalletHttp: () => async (request: GoogleWalletRequest) => {
    google.requests.push(request);
    return { status: google.respond(request), data: {} };
  },
}));

setupTestDatabase();

const ISSUER = "3388000000012345678";
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
let f: LoyaltyFixture;

beforeEach(async () => {
  google.requests.length = 0;
  google.respond = () => 200;
  vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", ISSUER);
  vi.stubEnv("GOOGLE_SA_EMAIL", "wallet@fidelipass-test.iam.gserviceaccount.com");
  vi.stubEnv("GOOGLE_SA_PRIVATE_KEY", privateKey.replace(/\n/g, "\\n")); // format « une ligne »
  vi.stubEnv("APP_URL", "https://fidelipass.test");
  vi.spyOn(console, "info").mockImplementation(() => {});
  f = await createLoyaltyFixture({ goal: 3, balance: 1, cooldownMinutes: 0, maxPerDay: 100 });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const loadCard = () => withMerchant(f.merchantId, async (tx) => (await loadGoogleCardData(tx, f.cardId))!);
const markCreated = () => superDb.update(cards).set({ googleObjectId: googleObjectId(f.cardId) }).where(eq(cards.id, f.cardId));
const paths = () => google.requests.map((r) => `${r.method} ${r.path}`);
const messages = () =>
  google.requests
    .filter((r) => r.path.endsWith("/addMessage"))
    .map((r) => (r.body as { message: { messageType: string; header: string } }).message);

describe("identifiants et contenu", () => {
  it("classe par programme et objet par carte, préfixés par l'émetteur", () => {
    expect(googleClassId(f.programId)).toBe(`${ISSUER}.program_${f.programId.replaceAll("-", "")}`);
    expect(googleObjectId(f.cardId)).toMatch(new RegExp(`^${ISSUER}\\.card_[0-9a-f]{32}$`));
  });

  it("objet : solde complet, objectif, QR fp: avec « À présenter au comptoir » dessous, état", async () => {
    const object = buildLoyaltyObject(await loadCard());
    expect(object).toMatchObject({
      classId: googleClassId(f.programId),
      state: "ACTIVE",
      loyaltyPoints: { label: "TAMPONS", balance: { int: 1 } },
      secondaryLoyaltyPoints: { balance: { int: 3 } },
      barcode: { type: "QR_CODE", value: `fp:${f.cardToken}`, alternateText: "À présenter au comptoir" },
    });
    // Sans identifiant ni nom de membre : Google afficherait l'identifiant de la carte sous le QR
    // et répéterait le prénom, déjà dans les champs.
    expect(object).not.toHaveProperty("accountId");
    expect(object).not.toHaveProperty("accountName");
  });

  it("objet : texte sous le QR dans la langue du client", async () => {
    await superDb.update(customers).set({ locale: "en" }).where(eq(customers.id, f.customerId));
    expect(buildLoyaltyObject(await loadCard()).barcode.alternateText).toBe("Show at the counter");
  });

  it("objet : adresse de la boutique dans les détails quand elle est renseignée", async () => {
    await superDb.update(stores).set({ address: "12 rue des Lilas, 75011 Paris" }).where(eq(stores.merchantId, f.merchantId));
    expect(buildLoyaltyObject(await loadCard()).textModulesData.at(-1)).toEqual({ id: "address", header: "Adresse", body: "12 rue des Lilas, 75011 Paris" });
  });

  it("objet : bannière de tampons propre à la carte (solde, objectif, version du design) et champs de la carte", async () => {
    const object = buildLoyaltyObject(await loadCard());
    expect(object.heroImage.sourceUri.uri).toBe(
      `https://fidelipass.test/api/v1/public/merchants/${f.slug}/wallet/strip?b=1&g=3&v=${designHash(DEFAULT_DESIGN)}`,
    );
    expect(object.heroImage.contentDescription.defaultValue.value).toBe("1 tampon sur 3");
    expect(object.textModulesData).toEqual([
      { id: "field1", header: "PRÉNOM", body: "Karim" },
      { id: "field2", header: "RÉCOMPENSE", body: "Coupe offerte" },
      { id: "rules", header: "Règles", body: "Coupe offerte au bout de 3 tampons. Montrez votre carte au comptoir." },
    ]);
  });

  it("design du patron : couleur de la classe, logo envoyé servi en PNG carré, libellé du compteur", async () => {
    const [logo] = await superDb
      .insert(media)
      .values({ merchantId: f.merchantId, kind: "logo", contentType: "image/png", width: 64, height: 64, bytes: Buffer.from("png"), sha256: "0".repeat(64) })
      .returning({ id: media.id });
    const design = { ...DEFAULT_DESIGN, colors: { ...DEFAULT_DESIGN.colors, background: "#7A1F1F" }, logo: { mediaId: logo!.id, showName: true }, balanceLabel: "Coupes" };
    await superDb.update(programs).set({ design }).where(eq(programs.id, f.programId));
    const card = await loadCard();
    expect(buildLoyaltyClass(card.program)).toMatchObject({
      hexBackgroundColor: "#7A1F1F",
      programLogo: { sourceUri: { uri: `https://fidelipass.test/api/v1/public/merchants/${f.slug}/wallet/logo?v=${designHash(design)}` } },
    });
    expect(buildLoyaltyObject(card).loyaltyPoints.label).toBe("COUPES");
  });

  it("Smart Tap (lecteur NFC) : absent par défaut ; activé, la classe l'autorise et la carte porte le contenu du QR", async () => {
    const card = await loadCard();
    expect(buildLoyaltyClass(card.program)).not.toHaveProperty("enableSmartTap");
    expect(buildLoyaltyObject(card)).not.toHaveProperty("smartTapRedemptionValue");
    vi.stubEnv("GOOGLE_SMART_TAP_ENABLED", "1");
    expect(buildLoyaltyClass(card.program)).toMatchObject({ enableSmartTap: true, redemptionIssuers: [ISSUER] });
    expect(buildLoyaltyObject(card)).toMatchObject({ smartTapRedemptionValue: `fp:${f.cardToken}` });
    // Carte créée avant l'activation : la valeur arrive avec la mise à jour suivante.
    await markCreated();
    await dispatchAfter(() => earn(f.actor(), { cardToken: f.cardToken, method: "scan" }));
    expect(google.requests[0]?.body).toMatchObject({ smartTapRedemptionValue: `fp:${f.cardToken}`, loyaltyPoints: { balance: { int: 2 } } });
  });

  it("classe : initiale du commerce en logo faute de logo envoyé, relecture demandée", async () => {
    const card = await loadCard();
    expect(buildLoyaltyClass(card.program)).toMatchObject({
      issuerName: "Comptoir Test",
      programName: "Carte de fidélité",
      programLogo: {
        sourceUri: { uri: `https://fidelipass.test/api/v1/public/merchants/${f.slug}/wallet/logo?v=${walletLogoVersion(DEFAULT_DESIGN, "Comptoir Test")}` },
      },
      hexBackgroundColor: "#1F3A5F",
      reviewStatus: "UNDER_REVIEW",
    });
  });

  it("classe : face avant = compteur et objectif, puis les deux champs du design de l'objet", async () => {
    const card = await loadCard();
    const field = (item: { firstValue: { fields: { fieldPath: string }[] } }) => item.firstValue.fields.map((f) => f.fieldPath);
    const rows = buildLoyaltyClass(card.program).classTemplateInfo.cardTemplateOverride.cardRowTemplateInfos;
    expect(rows.map((row) => [field(row.twoItems.startItem), field(row.twoItems.endItem)])).toEqual([
      [["object.loyaltyPoints.balance"], ["object.secondaryLoyaltyPoints.balance"]],
      [["object.textModulesData['field1']"], ["object.textModulesData['field2']"]],
    ]);
    // Les champs visés existent bien dans l'objet (identifiants des modules de texte).
    const ids = buildLoyaltyObject(card).textModulesData.map((m) => m.id);
    expect(ids).toEqual(expect.arrayContaining(["field1", "field2"]));
  });

  it("classe : l'ancien logo HTTPS du commerce reste utilisé tant qu'aucun logo n'est envoyé", async () => {
    await superDb.update(merchants).set({ logoUrl: "https://exemple.test/logo.png" }).where(eq(merchants.id, f.merchantId));
    expect(buildLoyaltyClass((await loadCard()).program).programLogo.sourceUri.uri).toBe("https://exemple.test/logo.png");
  });
});

describe("création de l'objet", () => {
  it("POST /loyaltyObject puis l'identifiant est enregistré sur la carte", async () => {
    await createGoogleCard(f.merchantId, f.cardId);
    expect(paths()).toEqual(["POST /loyaltyObject"]);
    expect((await loadCard()).googleObjectId).toBe(googleObjectId(f.cardId));
  });

  it("409 (déjà créé) n'est pas une erreur", async () => {
    google.respond = () => 409;
    await expect(createGoogleCard(f.merchantId, f.cardId)).resolves.toBeUndefined();
    expect((await loadCard()).googleObjectId).not.toBeNull();
  });

  it("classe absente (404) : la classe est créée puis l'objet", async () => {
    let objectAttempts = 0;
    google.respond = (r) => (r.path === "/loyaltyObject" && objectAttempts++ === 0 ? 404 : 200);
    await createGoogleCard(f.merchantId, f.cardId);
    expect(paths()).toEqual(["POST /loyaltyObject", "POST /loyaltyClass", "POST /loyaltyObject"]);
  });

  it("classe déjà existante (409) : mise à jour par PATCH, sans l'identifiant dans le corps", async () => {
    google.respond = (r) => (r.path === "/loyaltyClass" ? 409 : 200);
    await dispatchAfter(() => superDb.insert(outboxEvents).values({ merchantId: f.merchantId, kind: "wallet.google.class", payload: { programId: f.programId } }));
    expect(paths()).toEqual(["POST /loyaltyClass", `PATCH /loyaltyClass/${googleClassId(f.programId)}`]);
    expect(google.requests[1]?.body).not.toHaveProperty("id");
  });

  it("refus 400 : échec définitif ; 503 : nouvel essai", async () => {
    google.respond = () => 400;
    await expect(createGoogleCard(f.merchantId, f.cardId)).rejects.toBeInstanceOf(PermanentOutboxError);
    google.respond = () => 503;
    const error = await createGoogleCard(f.merchantId, f.cardId).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(PermanentOutboxError);
  });
});

async function dispatchAfter(action: () => Promise<unknown>) {
  await action();
  return dispatchOutbox();
}

describe("mise à jour et messages (quota 3 / carte / 24 h)", () => {
  it("objet pas encore créé : rien n'est envoyé (la création enverra l'état complet)", async () => {
    await updateGoogleCard(f.merchantId, f.cardId, "earn", 1);
    expect(google.requests).toEqual([]);
  });

  it("tampon : PATCH du solde complet, sans message (« presque là » coupé par le patron)", async () => {
    await markCreated();
    await superDb
      .update(merchants)
      .set({ automations: { near_reward: { enabled: false, header: "Presque là !", body: "Plus que {reste}." } } })
      .where(eq(merchants.id, f.merchantId));
    await dispatchAfter(() => earn(f.actor(), { cardToken: f.cardToken, method: "scan" }));
    expect(paths()).toEqual([`PATCH /loyaltyObject/${googleObjectId(f.cardId)}`]);
    expect(google.requests[0]?.body).toMatchObject({
      state: "ACTIVE",
      loyaltyPoints: { balance: { int: 2 } },
      heroImage: { sourceUri: { uri: expect.stringContaining("/wallet/strip?b=2&g=3&") } },
      textModulesData: expect.arrayContaining([expect.objectContaining({ id: "field1", body: "Karim" })]),
    });
  });

  it("plus qu'un tampon : message « Presque là » notifié, aussi au dos de la carte Apple", async () => {
    await markCreated();
    await dispatchAfter(() => earn(f.actor(), { cardToken: f.cardToken, method: "scan" })); // 2 / 3
    expect(messages()).toEqual([expect.objectContaining({ messageType: "TEXT_AND_NOTIFY", header: "Presque là !", body: "Plus que 1 tampon avant : Coupe offerte." })]);
    const [card] = await superDb.select({ lastMessage: cards.lastMessage }).from(cards).where(eq(cards.id, f.cardId));
    expect(card?.lastMessage).toBe("Plus que 1 tampon avant : Coupe offerte.");
  });

  it("récompense : texte écrit par le patron, rempli avec le prénom", async () => {
    await markCreated();
    await superDb
      .update(merchants)
      .set({ automations: { reward: { enabled: true, header: "Bravo {prenom} !", body: "{recompense} vous attend ({solde})." } } })
      .where(eq(merchants.id, f.merchantId));
    await dispatchAfter(async () => {
      await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
      await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
    });
    expect(messages()).toEqual([expect.objectContaining({ header: "Bravo Karim !", body: "Coupe offerte vous attend (3 / 3)." })]);
  });

  it("design changé (wallet.refresh) : la carte Google reçoit la nouvelle bannière, sans message", async () => {
    await markCreated();
    const design = { ...DEFAULT_DESIGN, banner: { kind: "library" as const, id: "barbier" as const, dim: 0.3 } };
    await superDb.update(programs).set({ design }).where(eq(programs.id, f.programId));
    await dispatchAfter(() => superDb.insert(outboxEvents).values({ merchantId: f.merchantId, kind: "wallet.refresh", payload: { cardIds: [f.cardId] } }));
    expect(paths()).toEqual([`PATCH /loyaltyObject/${googleObjectId(f.cardId)}`]);
    expect(google.requests[0]?.body).toMatchObject({ heroImage: { sourceUri: { uri: expect.stringContaining(`v=${designHash(design)}`) } } });
    expect(messages()).toEqual([]);
  });

  it("récompense débloquée : message avec notification", async () => {
    await markCreated();
    await dispatchAfter(async () => {
      await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
      await earn(f.actor(), { cardToken: f.cardToken, method: "scan" }); // 3 / 3
    });
    expect(messages()).toEqual([expect.objectContaining({ messageType: "TEXT_AND_NOTIFY", header: "Récompense disponible" })]);
    expect(await superDb.select().from(notificationQuota)).toHaveLength(1);
  });

  it("quota atteint : le message part sans notification", async () => {
    await markCreated();
    await superDb.insert(notificationQuota).values([1, 2, 3].map(() => ({ cardId: f.cardId, merchantId: f.merchantId })));
    await superDb.update(cards).set({ balance: 3 }).where(eq(cards.id, f.cardId));
    await dispatchAfter(() => redeem(f.actor(), { cardToken: f.cardToken, method: "scan" }));
    expect(messages()).toEqual([expect.objectContaining({ messageType: "TEXT", header: "Récompense utilisée" })]);
  });

  it("message de bienvenue : attend que l'objet existe, puis part sans notification", async () => {
    await expect(welcomeGoogleCard(f.merchantId, f.cardId, 7)).rejects.toThrow("pas encore créée");
    await markCreated();
    await welcomeGoogleCard(f.merchantId, f.cardId, 7);
    expect(messages()).toEqual([expect.objectContaining({ messageType: "TEXT", header: "Bienvenue chez Comptoir Test" })]);
  });
});

describe("lien d'ajout", () => {
  it("JWT RS256 signé par le compte de service, ne contenant que { id, classId }", async () => {
    const url = await googleSaveUrl(f.cardId, f.programId);
    expect(url.startsWith("https://pay.google.com/gp/v/save/")).toBe(true);
    const token = url.slice("https://pay.google.com/gp/v/save/".length);
    const { payload, protectedHeader } = await jwtVerify(token, await importSPKI(publicKey, "RS256"), { audience: "google" });
    expect(protectedHeader.alg).toBe("RS256");
    expect(payload).toMatchObject({
      iss: "wallet@fidelipass-test.iam.gserviceaccount.com",
      typ: "savetowallet",
      origins: ["https://fidelipass.test"],
      payload: { loyaltyObjects: [{ id: googleObjectId(f.cardId), classId: googleClassId(f.programId) }] },
    });
    const objects = (payload.payload as { loyaltyObjects: Record<string, unknown>[] }).loyaltyObjects;
    expect(Object.keys(objects[0] ?? {}).sort()).toEqual(["classId", "id"]);
  });

  it("GET /public/cards/{id}/google : 302 vers Google, objet créé s'il manquait ; carte d'un autre → 404", async () => {
    const cookie = `fp_customer=${await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId })}`;
    const call = (id: string) => googleRoute(new Request("http://localhost/", { headers: { cookie } }), { params: Promise.resolve({ id }) });
    const res = await call(f.cardId);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toMatch(/^https:\/\/pay\.google\.com\/gp\/v\/save\//);
    expect(paths()).toEqual(["POST /loyaltyObject"]);
    expect((await loadCard()).googleObjectId).not.toBeNull();

    const other = await createLoyaltyFixture();
    expect((await call(other.cardId)).status).toBe(404);
  });

  it("GET /public/cards/{id}/google sans compte émetteur : 503 WALLET_UNAVAILABLE, aucun appel à Google", async () => {
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "");
    const cookie = `fp_customer=${await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId })}`;
    const res = await googleRoute(new Request("http://localhost/", { headers: { cookie } }), { params: Promise.resolve({ id: f.cardId }) });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: { code: "WALLET_UNAVAILABLE" } });
    expect(google.requests).toEqual([]);
  });
});

describe("parcours complet par l'outbox", () => {
  it("inscription : objet créé puis message de bienvenue (réessayé si l'objet n'existait pas encore)", async () => {
    const created = await enrollFromPublicPage(f.merchantId, { firstName: "Inès", phone: "06 98 76 54 32", consentMarketing: false });
    if (created.status !== "created") throw new Error("inscription attendue");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await dispatchOutbox();
    await superDb.update(outboxEvents).set({ nextRunAt: sql`now() - interval '1 second'` }).where(eq(outboxEvents.status, "pending"));
    await dispatchOutbox();
    const statuses = (await superDb.select().from(outboxEvents)).map((e) => e.status);
    expect(statuses).toEqual(["done", "done"]);
    expect(paths()).toContain("POST /loyaltyObject");
    expect(messages()).toEqual([expect.objectContaining({ header: "Bienvenue chez Comptoir Test" })]);
  });

  it("le seed demande la création de la classe Google de son programme", async () => {
    await seedDemo();
    await dispatchOutbox();
    expect(paths()).toContain("POST /loyaltyClass");
  });

  it("sans compte Google en local : les événements passent sans appel", async () => {
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "");
    await createGoogleCard(f.merchantId, f.cardId);
    await updateGoogleCard(f.merchantId, f.cardId, "reward", 1);
    expect(google.requests).toEqual([]);
  });
});
