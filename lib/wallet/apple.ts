// Carte Apple Wallet (SPEC §8.1) : .pkpass signé par passkit-generator, à partir de
// wallet-models/loyalty.pass et de l'état de la carte en base.
import { join } from "node:path";
import { asc, eq } from "drizzle-orm";
import { PKPass } from "passkit-generator";
import { z } from "zod";
import { requireEnv } from "@/lib/db/client";
import { cards, customers, merchants, programs, stores } from "@/lib/db/schema";
import type { Tx } from "@/lib/db/tenant";

export type ApplePassData = {
  serialNumber: string;
  authenticationToken: string;
  qrToken: string;
  balance: number;
  goal: number;
  expired: boolean;
  lastMessage: string | null;
  firstName: string;
  merchant: { name: string; logoUrl: string | null };
  program: { type: "stamps" | "points"; rewardLabel: string; design: unknown };
  stores: { address: string | null; lat: number | null; lng: number | null }[];
};

const designSchema = z.object({
  bg: z.string().regex(/^#[0-9a-fA-F]{6}$/).catch("#1F3A5F"),
  fg: z.string().regex(/^#[0-9a-fA-F]{6}$/).catch("#FFFFFF"),
  label: z.string().regex(/^#[0-9a-fA-F]{6}$/).catch("#C8D6E5"),
  rulesText: z.string().max(500).optional().catch(undefined),
});

// Apple attend « rgb(r, g, b) » (format CSS), pas l'hexadécimal.
export function hexToRgb(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255})`;
}

// Certificats et identifiants présents : sans eux, aucune carte Apple ne peut être signée.
export function appleWalletConfigured(): boolean {
  return Boolean(
    process.env.APPLE_TEAM_ID &&
      process.env.APPLE_PASS_TYPE_ID &&
      process.env.APPLE_PASS_CERT &&
      process.env.APPLE_PASS_KEY &&
      process.env.APPLE_WWDR_CERT,
  );
}

// Les PEM des variables d'environnement arrivent souvent sur une ligne, avec des « \n » littéraux.
function pem(name: string): string {
  return requireEnv(name).replace(/\\n/g, "\n");
}

export async function loadApplePassData(tx: Tx, cardId: string): Promise<ApplePassData | null> {
  const [row] = await tx
    .select({
      serialNumber: cards.appleSerial,
      authenticationToken: cards.appleAuthToken,
      qrToken: cards.qrToken,
      balance: cards.balance,
      goal: cards.goal,
      status: cards.status,
      lastMessage: cards.lastMessage,
      firstName: customers.firstName,
      merchantName: merchants.name,
      logoUrl: merchants.logoUrl,
      type: programs.type,
      rewardLabel: programs.rewardLabel,
      design: programs.design,
    })
    .from(cards)
    .innerJoin(customers, eq(customers.id, cards.customerId))
    .innerJoin(programs, eq(programs.id, cards.programId))
    .innerJoin(merchants, eq(merchants.id, cards.merchantId))
    .where(eq(cards.id, cardId));
  if (!row?.serialNumber || !row.authenticationToken) return null;
  // Apple : 10 emplacements au maximum. La première boutique donne l'adresse du dos de la carte.
  const storeRows = await tx
    .select({ address: stores.address, lat: stores.lat, lng: stores.lng })
    .from(stores)
    .orderBy(asc(stores.createdAt))
    .limit(10);
  return {
    serialNumber: row.serialNumber,
    authenticationToken: row.authenticationToken,
    qrToken: row.qrToken,
    balance: row.balance,
    goal: row.goal,
    expired: row.status !== "active",
    lastMessage: row.lastMessage,
    firstName: row.firstName,
    merchant: { name: row.merchantName, logoUrl: row.logoUrl },
    program: { type: row.type, rewardLabel: row.rewardLabel, design: row.design },
    stores: storeRows,
  };
}

// Logo du commerce (HTTPS, PNG, 1 Mo max, 3 s max) ; en cas d'échec, le logo provisoire du modèle.
async function fetchLogo(url: string | null): Promise<Buffer | null> {
  if (!url?.startsWith("https://")) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!response.ok || !response.headers.get("content-type")?.includes("image/png")) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.length <= 1_000_000 ? buffer : null;
  } catch {
    return null;
  }
}

export async function buildApplePass(data: ApplePassData): Promise<Buffer> {
  const design = designSchema.parse(data.program.design ?? {});
  const unit = data.program.type === "stamps" ? "tampons" : "points";
  const pass = await PKPass.from(
    {
      model: join(process.cwd(), "wallet-models", "loyalty.pass"),
      certificates: {
        wwdr: pem("APPLE_WWDR_CERT"),
        signerCert: pem("APPLE_PASS_CERT"),
        signerKey: pem("APPLE_PASS_KEY"),
        signerKeyPassphrase: process.env.APPLE_PASS_KEY_PASSPHRASE || undefined,
      },
    },
    {
      passTypeIdentifier: requireEnv("APPLE_PASS_TYPE_ID"),
      teamIdentifier: requireEnv("APPLE_TEAM_ID"),
      serialNumber: data.serialNumber,
      authenticationToken: data.authenticationToken,
      webServiceURL: `${requireEnv("APP_URL")}/api/wallet/apple`,
      organizationName: data.merchant.name,
      description: `Carte de fidélité ${data.merchant.name}`,
      logoText: data.merchant.name,
      backgroundColor: hexToRgb(design.bg),
      foregroundColor: hexToRgb(design.fg),
      labelColor: hexToRgb(design.label),
      voided: data.expired, // client anonymisé : la carte apparaît comme expirée
    },
  );
  pass.type = "storeCard";
  pass.primaryFields.push({
    key: "balance",
    label: data.program.type === "stamps" ? "TAMPONS" : "POINTS",
    value: `${data.balance} / ${data.goal}`,
    changeMessage: "Votre carte : %@",
  });
  pass.secondaryFields.push({ key: "reward", label: "RÉCOMPENSE", value: data.program.rewardLabel });
  pass.backFields.push(
    {
      key: "rules",
      label: "Règles",
      value: design.rulesText ?? `${data.program.rewardLabel} au bout de ${data.goal} ${unit}. Montrez votre carte au comptoir.`,
    },
    { key: "news", label: "Actualité", value: data.lastMessage ?? "", changeMessage: "%@" },
    { key: "address", label: "Adresse", value: data.stores[0]?.address ?? "" },
  );
  pass.setBarcodes({ message: `fp:${data.qrToken}`, format: "PKBarcodeFormatQR", messageEncoding: "iso-8859-1" });
  const locations = data.stores.flatMap((s) =>
    s.lat !== null && s.lng !== null
      ? [{ latitude: s.lat, longitude: s.lng, relevantText: `Vous êtes près de ${data.merchant.name} !` }]
      : [],
  );
  if (locations.length > 0) pass.setLocations(...locations);
  const logo = await fetchLogo(data.merchant.logoUrl);
  if (logo) pass.addBuffer("logo.png", logo);
  return pass.getAsBuffer();
}

export const PKPASS_CONTENT_TYPE = "application/vnd.apple.pkpass";
