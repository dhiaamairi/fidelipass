// Carte Google Wallet (SPEC §8.2) : une LoyaltyClass par programme, un LoyaltyObject par carte,
// stockés chez Google et mis à jour par l'API. Chaque fonction envoie l'état COMPLET (rejouable).
import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { importPKCS8, SignJWT } from "jose";
import { parseCardDesign, type CardDesign } from "@/lib/card-design/schema";
import { cardTexts } from "@/lib/card-design/texts";
import { requireEnv } from "@/lib/db/client";
import { cards, customers, merchants, programs, stores } from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tenant";
import { translator } from "@/lib/i18n/catalog";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { unitLabel } from "@/lib/messaging/templates";
import { PermanentOutboxError } from "@/lib/outbox/errors";
import { googleHeroUrl, googleLogoUrl } from "./card-images";
import { googlePrivateKey, type GoogleWalletHttp, type GoogleWalletResponse } from "./google-http";

export type GoogleProgramData = {
  programId: string;
  name: string;
  type: "stamps" | "points";
  rewardLabel: string;
  design: CardDesign;
  merchant: { name: string; slug: string; logoUrl: string | null; country: string; locale: Locale };
};

export type GoogleCardData = {
  cardId: string;
  qrToken: string;
  balance: number;
  goal: number;
  expired: boolean;
  firstName: string;
  locale: Locale; // langue du client : libellés et messages de sa carte
  address: string | null; // première boutique du commerce, comme au dos de la carte Apple
  googleObjectId: string | null;
  program: GoogleProgramData;
};

const compact = (uuid: string) => uuid.replaceAll("-", "");
export const googleClassId = (programId: string) => `${requireEnv("GOOGLE_WALLET_ISSUER_ID")}.program_${compact(programId)}`;
export const googleObjectId = (cardId: string) => `${requireEnv("GOOGLE_WALLET_ISSUER_ID")}.card_${compact(cardId)}`;

// ---------------------------------------------------------------------
// Lecture de l'état en base
// ---------------------------------------------------------------------
const programColumns = {
  programId: programs.id,
  name: programs.name,
  type: programs.type,
  rewardLabel: programs.rewardLabel,
  design: programs.design,
  merchantName: merchants.name,
  slug: merchants.slug,
  logoUrl: merchants.logoUrl,
  country: merchants.country,
  merchantLocale: merchants.locale,
};

function toProgram(row: {
  programId: string;
  name: string;
  type: "stamps" | "points";
  rewardLabel: string;
  design: unknown;
  merchantName: string;
  slug: string;
  logoUrl: string | null;
  country: string;
  merchantLocale: string;
}): GoogleProgramData {
  return {
    programId: row.programId,
    name: row.name,
    type: row.type,
    rewardLabel: row.rewardLabel,
    design: parseCardDesign(row.design),
    merchant: {
      name: row.merchantName,
      slug: row.slug,
      logoUrl: row.logoUrl,
      country: row.country,
      locale: isLocale(row.merchantLocale) ? row.merchantLocale : DEFAULT_LOCALE,
    },
  };
}

export async function loadGoogleProgramData(tx: Tx, programId: string): Promise<GoogleProgramData | null> {
  const [row] = await tx
    .select(programColumns)
    .from(programs)
    .innerJoin(merchants, eq(merchants.id, programs.merchantId))
    .where(eq(programs.id, programId));
  return row ? toProgram(row) : null;
}

export async function loadGoogleCardData(tx: Tx, cardId: string): Promise<GoogleCardData | null> {
  const [row] = await tx
    .select({
      ...programColumns,
      cardId: cards.id,
      qrToken: cards.qrToken,
      balance: cards.balance,
      goal: cards.goal,
      status: cards.status,
      googleObjectId: cards.googleObjectId,
      firstName: customers.firstName,
      locale: customers.locale,
    })
    .from(cards)
    .innerJoin(customers, eq(customers.id, cards.customerId))
    .innerJoin(programs, eq(programs.id, cards.programId))
    .innerJoin(merchants, eq(merchants.id, cards.merchantId))
    .where(eq(cards.id, cardId));
  if (!row) return null;
  const [store] = await tx.select({ address: stores.address }).from(stores).orderBy(asc(stores.createdAt)).limit(1);
  return {
    cardId: row.cardId,
    qrToken: row.qrToken,
    balance: row.balance,
    goal: row.goal,
    expired: row.status !== "active",
    firstName: row.firstName,
    locale: isLocale(row.locale) ? row.locale : DEFAULT_LOCALE,
    address: store?.address?.trim() || null,
    googleObjectId: row.googleObjectId,
    program: toProgram(row),
  };
}

export async function saveGoogleObjectId(tx: Tx, cardId: string): Promise<void> {
  await tx.update(cards).set({ googleObjectId: googleObjectId(cardId) }).where(eq(cards.id, cardId));
}

// ---------------------------------------------------------------------
// Contenu envoyé à Google
// ---------------------------------------------------------------------
// Google exige un logo accessible publiquement en HTTPS : celui envoyé dans l'éditeur de carte,
// sinon l'ancien logo hébergé par le commerce, sinon l'initiale du commerce (même route que le logo).
function logoUri(program: GoogleProgramData): string {
  if (!program.design.logo.mediaId && program.merchant.logoUrl?.startsWith("https://")) return program.merchant.logoUrl;
  return googleLogoUrl(program.merchant.slug, program.design, program.merchant.name);
}

const text = (value: string, language: Locale) => ({ defaultValue: { language, value } });
const cardItem = (fieldPath: string) => ({ firstValue: { fields: [{ fieldPath }] } });

// Face avant, comme la carte web et Apple : compteur et objectif, puis les deux champs du design
// (« Prénom », « Récompense »…). Google masque un champ absent (« Aucun ») et une ligne vide.
const CARD_ROWS = [
  { twoItems: { startItem: cardItem("object.loyaltyPoints.balance"), endItem: cardItem("object.secondaryLoyaltyPoints.balance") } },
  { twoItems: { startItem: cardItem("object.textModulesData['field1']"), endItem: cardItem("object.textModulesData['field2']") } },
];

// Lecture NFC au comptoir (Google Smart Tap) : un lecteur compatible, branché en USB comme une
// douchette, reçoit la valeur de la carte. Seulement quand Google a activé Smart Tap pour le compte
// émetteur (identifiant de collecteur, clé du lecteur déposée dans la console Google Wallet).
export function googleSmartTapEnabled(): boolean {
  return process.env.GOOGLE_SMART_TAP_ENABLED === "1";
}

export function buildLoyaltyClass(program: GoogleProgramData) {
  return {
    id: googleClassId(program.programId),
    issuerName: program.merchant.name,
    programName: program.name,
    programLogo: { sourceUri: { uri: logoUri(program) }, contentDescription: text(program.merchant.name, program.merchant.locale) },
    hexBackgroundColor: program.design.colors.background,
    countryCode: program.merchant.country,
    classTemplateInfo: { cardTemplateOverride: { cardRowTemplateInfos: CARD_ROWS } },
    reviewStatus: "UNDER_REVIEW",
    // Le lecteur lit les cartes émises par la plateforme elle-même (un seul compte émetteur).
    ...(googleSmartTapEnabled() ? { enableSmartTap: true, redemptionIssuers: [requireEnv("GOOGLE_WALLET_ISSUER_ID")] } : {}),
  };
}

// Même contenu que la carte web et Apple : compteur, bannière de tampons propre à la carte (son
// adresse change avec le solde et le design, Google la relit), champs choisis, règles et adresse.
// Ni accountId ni accountName : Google afficherait l'identifiant technique de la carte sous le QR et
// en « ID de membre », et répéterait le prénom déjà présent dans les champs.
export function buildLoyaltyObject(card: GoogleCardData) {
  const { program } = card;
  const state = { type: program.type, balance: card.balance, goal: card.goal };
  const t = translator(card.locale, "notifications");
  const texts = cardTexts(program.design, { ...state, rewardLabel: program.rewardLabel, firstName: card.firstName }, translator(card.locale, "common"));
  const shown = Math.max(0, Math.min(card.balance, card.goal));
  const rules = program.design.rulesText ?? t("pass.defaultRules", { reward: program.rewardLabel, goal: card.goal, unit: unitLabel(program.type, card.goal, card.locale) });
  return {
    id: googleObjectId(card.cardId),
    classId: googleClassId(program.programId),
    state: card.expired ? "EXPIRED" : "ACTIVE",
    loyaltyPoints: { label: texts.header.label, balance: { int: card.balance } },
    secondaryLoyaltyPoints: { label: t("pass.goal").toLocaleUpperCase(card.locale), balance: { int: card.goal } },
    barcode: { type: "QR_CODE", value: `fp:${card.qrToken}`, alternateText: translator(card.locale, "common")("card.showAtCounter") },
    // Même contenu que le QR : le comptoir reçoit la carte du lecteur NFC comme d'une douchette.
    ...(googleSmartTapEnabled() ? { smartTapRedemptionValue: `fp:${card.qrToken}` } : {}),
    heroImage: {
      sourceUri: { uri: googleHeroUrl(program.merchant.slug, program.design, state) },
      contentDescription: text(t("pass.progress", { shown, unit: unitLabel(program.type, shown, card.locale), goal: card.goal }), card.locale),
    },
    textModulesData: [
      ...texts.fields.map((field) => ({ id: field.key, header: field.label, body: field.value })),
      { id: "rules", header: t("pass.rules"), body: rules },
      ...(card.address ? [{ id: "address", header: t("pass.address"), body: card.address }] : []),
    ],
  };
}

// ---------------------------------------------------------------------
// Appels à l'API
// ---------------------------------------------------------------------
function ok(response: GoogleWalletResponse): boolean {
  return response.status >= 200 && response.status < 300;
}

// 400 : requête refusée telle quelle, inutile de réessayer ; le reste (401, 429, 5xx) sera réessayé.
function fail(action: string, response: GoogleWalletResponse): never {
  if (response.status === 400) throw new PermanentOutboxError(`Google Wallet ${action} refusé (400)`);
  throw new Error(`Google Wallet ${action} en échec (${response.status})`);
}

export async function upsertLoyaltyClass(http: GoogleWalletHttp, program: GoogleProgramData): Promise<void> {
  const loyaltyClass = buildLoyaltyClass(program);
  const created = await http({ method: "POST", path: "/loyaltyClass", body: loyaltyClass });
  if (ok(created)) return;
  if (created.status !== 409) fail("création de classe", created);
  const { id, ...changes } = loyaltyClass; // déjà créée : mise à jour (nouvelle relecture par Google)
  const patched = await http({ method: "PATCH", path: `/loyaltyClass/${id}`, body: changes });
  if (!ok(patched)) fail("mise à jour de classe", patched);
}

// 409 = objet déjà créé : pas une erreur. Classe absente (404) : créée, puis nouvel essai.
export async function createLoyaltyObject(http: GoogleWalletHttp, card: GoogleCardData): Promise<void> {
  const object = buildLoyaltyObject(card);
  let response = await http({ method: "POST", path: "/loyaltyObject", body: object });
  if (response.status === 404) {
    await upsertLoyaltyClass(http, card.program);
    response = await http({ method: "POST", path: "/loyaltyObject", body: object });
  }
  if (!ok(response) && response.status !== 409) fail("création de carte", response);
}

// Solde complet (jamais « +1 ») avec la bannière et les champs qui en dépendent ; objet absent
// chez Google (404) : recréé avec l'état courant. La valeur Smart Tap suit aussi : une carte créée
// avant l'activation la reçoit à sa prochaine mise à jour.
export async function updateLoyaltyObject(http: GoogleWalletHttp, card: GoogleCardData): Promise<void> {
  const { id, state, loyaltyPoints, secondaryLoyaltyPoints, heroImage, textModulesData, smartTapRedemptionValue } = buildLoyaltyObject(card);
  const response = await http({
    method: "PATCH",
    path: `/loyaltyObject/${id}`,
    body: { state, loyaltyPoints, secondaryLoyaltyPoints, heroImage, textModulesData, ...(smartTapRedemptionValue ? { smartTapRedemptionValue } : {}) },
  });
  if (response.status === 404) return createLoyaltyObject(http, card);
  if (!ok(response)) fail("mise à jour de carte", response);
}

export async function addMessage(
  http: GoogleWalletHttp,
  cardId: string,
  message: { header: string; body: string; notify: boolean; id?: string },
): Promise<void> {
  const response = await http({
    method: "POST",
    path: `/loyaltyObject/${googleObjectId(cardId)}/addMessage`,
    body: {
      message: {
        id: message.id ?? randomUUID(),
        header: message.header,
        body: message.body,
        messageType: message.notify ? "TEXT_AND_NOTIFY" : "TEXT",
      },
    },
  });
  if (!ok(response)) fail("message", response);
}

// Lien « Ajouter à Google Wallet » : JWT RS256 signé avec la clé du compte de service, ne
// contenant que { id, classId } (l'objet existe déjà chez Google).
export async function googleSaveUrl(cardId: string, programId: string): Promise<string> {
  const key = await importPKCS8(googlePrivateKey(), "RS256");
  const token = await new SignJWT({
    origins: [requireEnv("APP_URL")],
    typ: "savetowallet",
    payload: { loyaltyObjects: [{ id: googleObjectId(cardId), classId: googleClassId(programId) }] },
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(requireEnv("GOOGLE_SA_EMAIL"))
    .setAudience("google")
    .setIssuedAt()
    .sign(key);
  return `https://pay.google.com/gp/v/save/${token}`;
}

