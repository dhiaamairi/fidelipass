// Carte Apple Wallet (SPEC §8.1) : .pkpass signé par passkit-generator, à partir de
// wallet-models/loyalty.pass et de l'état de la carte en base.
import { join } from "node:path";
import { asc, eq } from "drizzle-orm";
import { PKPass } from "passkit-generator";
import type { DesignImages } from "@/lib/card-design/png";
import { parseCardDesign, type CardDesign } from "@/lib/card-design/schema";
import { cardTexts } from "@/lib/card-design/texts";
import { loadDesignMedia } from "@/lib/dashboard/media";
import { requireEnv } from "@/lib/db/client";
import { cards, customers, merchants, programs, stores } from "@/lib/db/schema";
import { describeBonusRule, parseBonusRules } from "@/lib/loyalty/bonus";
import type { Tx } from "@/lib/db/tenant";
import { translator } from "@/lib/i18n/catalog";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { unitLabel } from "@/lib/messaging/templates";
import { appleImages } from "./card-images";

export type ApplePassData = {
  serialNumber: string;
  authenticationToken: string;
  qrToken: string;
  balance: number;
  goal: number;
  expired: boolean;
  lastMessage: string | null;
  firstName: string;
  locale: Locale; // langue du client : libellés de la carte et notifications
  merchant: { name: string; logoUrl: string | null };
  program: { type: "stamps" | "points"; rewardLabel: string; design: CardDesign; images: DesignImages; bonuses?: string[] };
  stores: { address: string | null; lat: number | null; lng: number | null }[];
};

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

// Lecture NFC au comptoir (protocole Apple VAS) : un lecteur compatible, branché en USB comme une
// douchette, tape le message de la carte. Il faut un certificat de carte avec le droit NFC (accordé
// par Apple sur demande) et la clé publique du lecteur (X.509 SubjectPublicKeyInfo, ECDH P-256, en
// base64). Sans eux, aucune carte ne porte de NFC : l'iPhone refuserait une carte NFC mal signée.
export function appleNfcPublicKey(): string | null {
  const key = process.env.APPLE_NFC_PUBLIC_KEY?.replace(/\s/g, "");
  return key ? key : null;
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
      locale: customers.locale,
      merchantName: merchants.name,
      logoUrl: merchants.logoUrl,
      type: programs.type,
      rewardLabel: programs.rewardLabel,
      design: programs.design,
      bonusRules: programs.bonusRules,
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
  const design = parseCardDesign(row.design);
  return {
    serialNumber: row.serialNumber,
    authenticationToken: row.authenticationToken,
    qrToken: row.qrToken,
    balance: row.balance,
    goal: row.goal,
    expired: row.status !== "active",
    lastMessage: row.lastMessage,
    firstName: row.firstName,
    locale: isLocale(row.locale) ? row.locale : DEFAULT_LOCALE,
    merchant: { name: row.merchantName, logoUrl: row.logoUrl },
    program: {
      type: row.type,
      rewardLabel: row.rewardLabel,
      design,
      images: await loadDesignMedia(tx, design),
      bonuses: parseBonusRules(row.bonusRules).map((rule) => describeBonusRule(rule, row.type, translator(isLocale(row.locale) ? row.locale : DEFAULT_LOCALE, "common"))),
    },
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
  const { design } = data.program;
  const state = { type: data.program.type, balance: data.balance, goal: data.goal };
  const t = translator(data.locale, "notifications");
  const texts = cardTexts(design, { ...state, rewardLabel: data.program.rewardLabel, firstName: data.firstName }, translator(data.locale, "common"));
  const unit = unitLabel(data.program.type, data.goal, data.locale);
  const images = await appleImages(design, state, data.program.images);
  const hasLogo = images.some((f) => f.name === "logo.png");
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
      description: t("pass.description", { merchant: data.merchant.name }),
      // Nom à côté du logo, sauf si le logo du commerce le contient déjà.
      ...(design.logo.showName || !hasLogo ? { logoText: data.merchant.name } : {}),
      backgroundColor: hexToRgb(design.colors.background),
      foregroundColor: hexToRgb(design.colors.text),
      labelColor: hexToRgb(design.colors.label),
      voided: data.expired, // client anonymisé : la carte apparaît comme expirée
    },
  );
  pass.type = "storeCard";
  // Compteur en haut à droite ; le bandeau (strip) montre les tampons, sans texte par-dessus.
  pass.headerFields.push({ key: "balance", label: texts.header.label, value: texts.header.value, changeMessage: t("pass.balanceChanged") });
  // Jusqu'à quatre champs : les deux premiers en champs secondaires, les suivants en champs
  // auxiliaires (une carte magasin en affiche quatre au plus, sous le bandeau).
  texts.fields.forEach((field, i) => {
    const entry = { key: field.key, label: field.label, value: field.value, ...(i % 2 === 1 ? { textAlignment: "PKTextAlignmentRight" as const } : {}) };
    (i < 2 ? pass.secondaryFields : pass.auxiliaryFields).push(entry);
  });
  pass.backFields.push(
    {
      key: "rules",
      label: t("pass.rules"),
      value: design.rulesText ?? t("pass.defaultRules", { reward: data.program.rewardLabel, goal: data.goal, unit }),
    },
    { key: "news", label: t("pass.news"), value: data.lastMessage ?? "", changeMessage: "%@" },
    { key: "address", label: t("pass.address"), value: data.stores[0]?.address ?? "" },
  );
  // Règles bonus du programme (« Double tampon le mardi »), sous les règles.
  if (data.program.bonuses?.length) pass.backFields.splice(1, 0, { key: "bonus", label: "Bonus", value: data.program.bonuses.join("\n") });
  pass.setBarcodes({ message: `fp:${data.qrToken}`, format: "PKBarcodeFormatQR", messageEncoding: "iso-8859-1" });
  // Même contenu que le QR : le comptoir reçoit la carte du lecteur NFC comme d'une douchette.
  const nfcKey = appleNfcPublicKey();
  if (nfcKey && !data.expired) pass.setNFC({ message: `fp:${data.qrToken}`, encryptionPublicKey: nfcKey });
  const locations = data.stores.flatMap((s) =>
    s.lat !== null && s.lng !== null
      ? [{ latitude: s.lat, longitude: s.lng, relevantText: t("pass.nearby", { merchant: data.merchant.name }) }]
      : [],
  );
  if (locations.length > 0) pass.setLocations(...locations);
  for (const file of images) pass.addBuffer(file.name, file.buffer);
  // Ancien logo hébergé par le commerçant (URL HTTPS), si aucun logo n'a été envoyé dans l'éditeur.
  if (!hasLogo) {
    const logo = await fetchLogo(data.merchant.logoUrl);
    if (logo) pass.addBuffer("logo.png", logo);
  }
  return pass.getAsBuffer();
}

export const PKPASS_CONTENT_TYPE = "application/vnd.apple.pkpass";
