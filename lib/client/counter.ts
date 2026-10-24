// Comptoir côté navigateur : jetons de l'appareil et de l'employé, appels authentifiés,
// et petites règles d'affichage (sans réseau, testables).
import { formatDateTime } from "@/lib/i18n/format";
import type { Translator } from "@/lib/i18n/translator";
import { api } from "./api";

export type StaffRole = "owner" | "manager" | "staff";
export type StaffSession = { sessionToken: string; expiresAt: string; staff: { id: string; name: string; role: StaffRole } };
export type CounterMethod = "scan" | "phone" | "scanner_usb" | "nfc";

export type CounterCardSheet = {
  cardToken: string;
  firstName: string;
  balance: number;
  goal: number;
  remaining: number;
  rewardAvailable: boolean;
  rewardLabel: string;
  programType: "stamps" | "points";
  askAmount: boolean; // tampons : montant facultatif demandé (option du commerçant)
  bonus: { multiplier: number; until: string | null; label: string } | null; // règle bonus en cours
  // Offres limitées en cours (absent d'une fiche gardée hors ligne par une ancienne version).
  offers?: { id: string; title: string; details: string | null; endsAt: string; oncePerCustomer: boolean; used: boolean }[];
  recent: {
    transactionId: string;
    type: "earn" | "redeem" | "adjust";
    delta: number;
    createdAt: string;
    voided: boolean;
    staffId: string | null;
    staffName: string | null;
  }[];
};

export type CardView = { firstName: string; balance: number; goal: number; rewardAvailable: boolean; rewardLabel: string };
// `referralBonus` : premier passage d'un client parrainé (bonus pour lui et son parrain).
export type OperationResult = { transactionId: string; card: CardView; replay: boolean; referralBonus?: number };
export type CounterEnrollResult = { status: "created" | "existing"; cardId: string; cardToken: string; card: CardView };

// Demande de tampon envoyée par un client qui a scanné le QR du comptoir.
export type CheckinRequest = {
  id: string;
  createdAt: string;
  expiresAt: string;
  firstName: string;
  balance: number;
  goal: number;
  programType: "stamps" | "points";
  rewardLabel: string;
  rewardAvailable: boolean;
};
export type CounterQrResponse = { path: string; url: string | null; merchantName: string; expiresAt: string };

// Même délai que le serveur (VOID_WINDOW_MINUTES) : au-delà, seul un manager ou le patron annule.
export const VOID_WINDOW_MS = 5 * 60 * 1000;

const DEVICE_KEY = "fp_device_token";
const STAFF_KEY = "fp_staff_session";

// ---------------------------------------------------------------------
// Stockage local (la tablette du comptoir garde son jeton jusqu'à révocation par le patron)
// ---------------------------------------------------------------------
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // stockage indisponible (navigation privée) : l'appareil devra être réactivé
  }
}

export const deviceStore = {
  get: () => read(DEVICE_KEY),
  set: (token: string) => write(DEVICE_KEY, token),
  clear: () => {
    write(DEVICE_KEY, null);
    write(STAFF_KEY, null);
  },
};

export const staffStore = {
  get(now = Date.now()): StaffSession | null {
    const raw = read(STAFF_KEY);
    if (!raw) return null;
    try {
      const session = JSON.parse(raw) as StaffSession;
      return new Date(session.expiresAt).getTime() > now ? session : null;
    } catch {
      return null;
    }
  },
  set: (session: StaffSession) => write(STAFF_KEY, JSON.stringify(session)),
  clear: () => write(STAFF_KEY, null),
};

// Appel authentifié : jeton d'appareil + session employé ; clé d'idempotence pour les écritures.
// `sessionToken` : envoi sous la session d'un autre employé (opérations faites hors ligne).
export function counterApi<T>(
  path: string,
  options: { method?: string; body?: unknown; idempotencyKey?: string; sessionToken?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  const device = deviceStore.get();
  if (device) headers.authorization = `Bearer ${device}`;
  const session = options.sessionToken ?? staffStore.get()?.sessionToken;
  if (session) headers["x-staff-session"] = session;
  if (options.idempotencyKey) headers["idempotency-key"] = options.idempotencyKey;
  return api<T>(path, { method: options.method, body: options.body, headers });
}

// ---------------------------------------------------------------------
// Règles d'affichage
// ---------------------------------------------------------------------

// Contenu d'un QR de carte (« fp:<jeton> ») ou saisie de la douchette ; null si ce n'est pas une carte.
export function parseCardCode(raw: string): string | null {
  const value = raw.trim();
  const token = value.startsWith("fp:") ? value.slice(3) : value;
  return /^[A-Za-z0-9_-]{16,64}$/.test(token) ? token : null;
}

// Bouton « Annuler » proposé seulement quand le serveur l'acceptera : un employé annule ses propres
// opérations dans les 5 minutes, un manager ou le patron toutes. Le serveur reste seul juge.
export function canVoid(
  op: { type: string; voided: boolean; createdAt: string; staffId: string | null },
  staff: { id: string; role: StaffRole },
  now = Date.now(),
): boolean {
  if (op.voided || op.type === "adjust") return false;
  if (staff.role === "owner" || staff.role === "manager") return true;
  return op.staffId === staff.id && now - new Date(op.createdAt).getTime() < VOID_WINDOW_MS;
}

export function operationLabel(
  op: { type: "earn" | "redeem" | "adjust"; delta: number },
  programType: "stamps" | "points",
  t: Translator<"common">,
): string {
  if (op.type === "redeem") return t("labels.opRedeem");
  const count = Math.abs(op.delta);
  const unit = t(programType === "stamps" ? "card.units.stamps" : "card.units.points", { count });
  return t(op.type === "adjust" ? "labels.opAdjust" : "labels.opEarn", { sign: op.delta >= 0 ? "+" : "−", count, unit });
}

export function timeLabel(iso: string, t: Translator<"common">, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return t("labels.justNow");
  if (minutes < 60) return t("labels.minutesAgo", { n: minutes });
  return formatDateTime(t.locale, iso, { dateStyle: "short", timeStyle: "short" });
}
