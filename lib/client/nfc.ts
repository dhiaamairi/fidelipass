// Web NFC depuis le navigateur : lire et écrire des étiquettes NFC (autocollants, cartes,
// porte-clés NTAG). L'API n'existe que dans Chrome sur Android, en HTTPS ; ailleurs (iPhone,
// ordinateur) les boutons NFC ne s'affichent pas. L'iPhone lit quand même nativement le lien d'un
// présentoir NFC (sans navigateur ouvert), ce qui suffit au client.
// Un navigateur ne peut pas faire passer le téléphone pour une carte NFC : la tablette ne lit donc
// pas une carte web ni un Wallet, seulement une étiquette.
// Types écrits ici (l'API manque à lib.dom de TypeScript) : seulement ce que l'application utilise.
import { parseCardCode } from "./counter";

export type NfcRecordInit = { recordType: "text" | "url"; data: string };
type NfcRecord = { recordType: string; mediaType?: string; encoding?: string; data?: DataView };
type NfcReadingEvent = Event & { message: { records: readonly NfcRecord[] } };
type NfcReader = EventTarget & {
  scan(options?: { signal?: AbortSignal }): Promise<void>;
  write(message: { records: NfcRecordInit[] }, options?: { signal?: AbortSignal }): Promise<void>;
  onreading: ((event: NfcReadingEvent) => void) | null;
  onreadingerror: ((event: Event) => void) | null;
};

function readerClass(): (new () => NfcReader) | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { NDEFReader?: new () => NfcReader }).NDEFReader;
  return typeof ctor === "function" ? ctor : null;
}

export function nfcSupported(): boolean {
  return readerClass() !== null;
}

// « granted » : la lecture peut démarrer seule ; sinon il faut un geste (bouton) pour la demande d'accès.
export async function nfcPermission(): Promise<PermissionState | "unknown"> {
  try {
    return (await navigator.permissions.query({ name: "nfc" as PermissionName })).state;
  } catch {
    return "unknown";
  }
}

export type NfcErrorKind = "denied" | "disabled" | "unsupported" | "aborted" | "io" | "failed";

// Refus d'accès, NFC coupé dans les réglages d'Android, appareil sans NFC, étiquette retirée trop tôt.
export function nfcErrorKind(error: unknown): NfcErrorKind {
  const name = typeof error === "object" && error !== null && "name" in error ? String(error.name) : "";
  if (name === "NotAllowedError") return "denied";
  if (name === "NotReadableError") return "disabled";
  if (name === "NotSupportedError") return "unsupported";
  if (name === "AbortError") return "aborted";
  if (name === "NetworkError") return "io";
  return "failed";
}

// Texte d'un enregistrement : lien (préfixe « https:// » déjà développé par le navigateur) ou texte.
export function recordText(record: NfcRecord): string | null {
  if (!record.data) return null;
  const textual =
    record.recordType === "url" ||
    record.recordType === "absolute-url" ||
    record.recordType === "text" ||
    (record.recordType === "mime" && record.mediaType?.startsWith("text/") === true);
  if (!textual) return null;
  try {
    return new TextDecoder(record.recordType === "text" ? (record.encoding ?? "utf-8") : "utf-8").decode(record.data);
  } catch {
    return null; // encodage inconnu
  }
}

// Carte ou porte-clés NFC d'un client : le même contenu que le QR de sa carte (« fp:<jeton> »).
export function cardTagRecords(cardToken: string): NfcRecordInit[] {
  return [{ recordType: "text", data: `fp:${cardToken}` }];
}

// Autocollant du présentoir : le lien complet, que tout téléphone ouvre sans application.
export function standTagRecords(url: string): NfcRecordInit[] {
  return [{ recordType: "url", data: url }];
}

const CHECKIN_PATH = /^\/(?:[a-z]{2}\/)?q\/[a-z0-9-]{1,64}\/?$/;

// Lien d'un présentoir lu par la carte web : seul le chemin compte, ouvert sur cette même adresse
// (le cookie de la carte y est). Null si l'étiquette n'est pas un présentoir FidéliPass.
export function standPathFromTag(texts: readonly string[]): string | null {
  for (const text of texts) {
    let url: URL;
    try {
      url = new URL(text.trim());
    } catch {
      continue;
    }
    const token = url.searchParams.get("n");
    if (CHECKIN_PATH.test(url.pathname) && token && /^[A-Za-z0-9_.-]{10,120}$/.test(token)) return `${url.pathname}?n=${token}`;
  }
  return null;
}

// Écriture en cours (et 2 s après) : la lecture du comptoir ignore l'étiquette que l'on écrit.
let writes = 0;
let lastWriteEnd = 0;

export function nfcWriteInProgress(now = Date.now()): boolean {
  return writes > 0 || now - lastWriteEnd < 2000;
}

export async function writeNfcTag(records: NfcRecordInit[], signal?: AbortSignal): Promise<void> {
  const Reader = readerClass();
  if (!Reader) throw new DOMException("Web NFC indisponible", "NotSupportedError");
  writes += 1;
  try {
    await new Reader().write({ records }, { signal });
  } finally {
    writes -= 1;
    lastWriteEnd = Date.now();
  }
}

// Lecture continue jusqu'à `signal.abort()`. Chaque étiquette approchée donne ses textes (vide si
// l'étiquette est vierge) ; null si rien n'est lisible en NFC (un téléphone, une carte bancaire,
// une étiquette retirée trop tôt).
export async function startNfcScan(onTag: (texts: string[] | null) => void, signal: AbortSignal): Promise<void> {
  const Reader = readerClass();
  if (!Reader) throw new DOMException("Web NFC indisponible", "NotSupportedError");
  const reader = new Reader();
  reader.onreading = (event) => onTag(event.message.records.map(recordText).filter((text): text is string => text !== null));
  reader.onreadingerror = () => onTag(null);
  signal.addEventListener("abort", () => {
    reader.onreading = null;
    reader.onreadingerror = null;
  });
  await reader.scan({ signal });
}

export type CounterTagAction = { kind: "card"; code: string } | { kind: "ignore" } | { kind: "error"; reason: "unreadable" | "blank" | "notACard" };

// Ce que la tablette fait d'une étiquette lue. Son propre présentoir (l'autocollant collé sur le
// support, tout près d'elle) est ignoré sans message : la tablette le croise sans arrêt.
export function counterTagAction(texts: readonly string[] | null): CounterTagAction {
  if (texts === null) return { kind: "error", reason: "unreadable" };
  const code = texts.find((text) => parseCardCode(text) !== null);
  if (code) return { kind: "card", code };
  if (standPathFromTag(texts)) return { kind: "ignore" };
  return { kind: "error", reason: texts.length === 0 ? "blank" : "notACard" };
}
