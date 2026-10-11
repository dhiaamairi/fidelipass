// Carte Google Wallet (SPEC §8.2) : une LoyaltyClass par programme, un LoyaltyObject par carte,
// stockés chez Google et mis à jour par l'API. Chaque fonction envoie l'état COMPLET (rejouable).
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { importPKCS8, SignJWT } from "jose";
import { z } from "zod";
import { requireEnv } from "@/lib/db/client";
import { cards, customers, merchants, programs } from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tenant";
import { PermanentOutboxError } from "@/lib/outbox/errors";
import { googlePrivateKey, type GoogleWalletHttp, type GoogleWalletResponse } from "./google-http";

export type GoogleProgramData = {
  programId: string;
  name: string;
  type: "stamps" | "points";
  rewardLabel: string;
  design: unknown;
  merchant: { name: string; logoUrl: string | null; country: string };
};

export type GoogleCardData = {
  cardId: string;
  qrToken: string;
  balance: number;
  goal: number;
  expired: boolean;
  firstName: string;
  googleObjectId: string | null;
  program: GoogleProgramData;
};

const designSchema = z.object({ bg: z.string().regex(/^#[0-9a-fA-F]{6}$/).catch("#1F3A5F") });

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
  logoUrl: merchants.logoUrl,
  country: merchants.country,
};

function toProgram(row: {
  programId: string;
  name: string;
  type: "stamps" | "points";
  rewardLabel: string;
  design: unknown;
  merchantName: string;
  logoUrl: string | null;
  country: string;
}): GoogleProgramData {
  return {
    programId: row.programId,
    name: row.name,
    type: row.type,
    rewardLabel: row.rewardLabel,
    design: row.design,
    merchant: { name: row.merchantName, logoUrl: row.logoUrl, country: row.country },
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
    })
    .from(cards)
    .innerJoin(customers, eq(customers.id, cards.customerId))
    .innerJoin(programs, eq(programs.id, cards.programId))
    .innerJoin(merchants, eq(merchants.id, cards.merchantId))
    .where(eq(cards.id, cardId));
  if (!row) return null;
  return {
    cardId: row.cardId,
    qrToken: row.qrToken,
    balance: row.balance,
    goal: row.goal,
    expired: row.status !== "active",
    firstName: row.firstName,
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
// Google exige un logo accessible publiquement en HTTPS : celui du commerce, sinon le logo par défaut.
function logoUri(program: GoogleProgramData): string {
  return program.merchant.logoUrl?.startsWith("https://")
    ? program.merchant.logoUrl
    : `${requireEnv("APP_URL")}/wallet/logo.png`;
}

export function buildLoyaltyClass(program: GoogleProgramData) {
  return {
    id: googleClassId(program.programId),
    issuerName: program.merchant.name,
    programName: program.name,
    programLogo: {
      sourceUri: { uri: logoUri(program) },
      contentDescription: { defaultValue: { language: "fr", value: program.merchant.name } },
    },
    hexBackgroundColor: designSchema.parse(program.design ?? {}).bg,
    countryCode: program.merchant.country,
    reviewStatus: "UNDER_REVIEW",
  };
}

export function buildLoyaltyObject(card: GoogleCardData) {
  const unit = card.program.type === "stamps" ? "Tampons" : "Points";
  return {
    id: googleObjectId(card.cardId),
    classId: googleClassId(card.program.programId),
    state: card.expired ? "EXPIRED" : "ACTIVE",
    accountId: card.cardId,
    accountName: card.firstName,
    loyaltyPoints: { label: unit, balance: { int: card.balance } },
    secondaryLoyaltyPoints: { label: "Objectif", balance: { int: card.goal } },
    barcode: { type: "QR_CODE", value: `fp:${card.qrToken}` },
    textModulesData: [{ id: "reward", header: "Récompense", body: card.program.rewardLabel }],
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

// Solde complet (jamais « +1 ») ; objet absent chez Google (404) : recréé avec l'état courant.
export async function updateLoyaltyObject(http: GoogleWalletHttp, card: GoogleCardData): Promise<void> {
  const { id, state, loyaltyPoints, secondaryLoyaltyPoints } = buildLoyaltyObject(card);
  const response = await http({ method: "PATCH", path: `/loyaltyObject/${id}`, body: { state, loyaltyPoints, secondaryLoyaltyPoints } });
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

