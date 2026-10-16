// Tableau de bord côté navigateur : types renvoyés par /api/v1/dashboard/*, libellés et règles
// d'affichage (sans réseau, testables).
import type { Locale } from "@/lib/i18n/config";
import { formatDate as formatLocaleDate, formatDateTime as formatLocaleDateTime, formatNumber } from "@/lib/i18n/format";
import type { Translator } from "@/lib/i18n/translator";
import type { CardDesign } from "@/lib/card-design/schema";

export type SubscriptionStatus = "trialing" | "active" | "past_due" | "paused" | "canceled";
export type Plan = "essential" | "pro";
export type BillingInterval = "month" | "year";
export type StaffRole = "owner" | "manager" | "staff";

export type Account = {
  merchant: { id: string; name: string; slug: string; ownerEmail: string; logoUrl: string | null };
  subscription: {
    plan: Plan;
    interval: BillingInterval;
    status: SubscriptionStatus;
    currentPeriodEnd: string | null;
    trialEnd: string | null;
  } | null;
};

export type Overview = {
  period: { from: string; to: string };
  customers: { total: number; new: number };
  visits: number;
  rewards: number;
  returnRate30d: number | null;
};

export type CustomerListItem = {
  id: string;
  firstName: string;
  phone: string;
  consentMarketing: boolean;
  lastVisitAt: string | null;
  createdAt: string;
  balance: number | null;
};
export type CustomerPage = { items: CustomerListItem[]; nextCursor: string | null };

export type CustomerDetail = {
  id: string;
  firstName: string;
  phoneE164: string;
  birthday: string | null;
  consentMarketingAt: string | null;
  lastVisitAt: string | null;
  createdAt: string;
  cards: { id: string; balance: number; goal: number; status: string; createdAt: string }[];
  history: {
    id: string;
    type: "earn" | "redeem" | "adjust";
    delta: number;
    method: string;
    reason: string | null;
    createdAt: string;
    voidedAt: string | null;
    staffName: string | null;
  }[];
};

export type AtRiskCustomer = { id: string; firstName: string; lastVisitAt: string; consentMarketing: boolean; balance: number; goal: number };

export type Program = {
  id: string;
  name: string;
  type: "stamps" | "points";
  goal: number;
  pointsPerUnit: string;
  welcomeStamps: number;
  cooldownMinutes: number;
  maxPerDay: number;
  rewardLabel: string;
  design: CardDesign;
};

export type StaffMember = { id: string; name: string; role: StaffRole; storeId: string | null; active: boolean; createdAt: string };
export type Store = { id: string; name: string; address: string | null; createdAt: string };
export type Device = {
  id: string;
  label: string | null;
  kind: "counter" | "nfc_stand";
  storeId: string | null;
  lastSeenAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};
export type StaffActivity = {
  days: number;
  average: number;
  staff: { id: string; name: string; role: StaffRole; earns: number; voids: number; othersAverage: number; alert: boolean }[];
};

// ---------------------------------------------------------------------
// Libellés
// ---------------------------------------------------------------------
export function roleLabel(role: StaffRole, t: Translator<"common">): string {
  return t(`labels.roles.${role}`);
}

// Tarifs de SPEC §10 (HT). Le contenu de chaque offre reste à définir par FidéliPass.
export const PLANS: { id: Plan; month: number; year: number }[] = [
  { id: "essential", month: 29, year: 288 },
  { id: "pro", month: 49, year: 468 },
];

export function planName(plan: string, t: Translator<"common">): string {
  return t.dynamic(`labels.plans.${plan}`) ?? plan;
}

export function subscriptionLabel(subscription: Account["subscription"], t: Translator<"common">): string {
  if (!subscription) return t("labels.noSubscription");
  const status: SubscriptionStatus = subscription.status;
  return t("labels.planStatus", { plan: planName(subscription.plan, t), status: t(`labels.subscriptionStatus.${status}`) });
}

// SPEC §10 : paused/canceled → tableau de bord en lecture seule (comptoir et cartes toujours actifs).
export function isReadOnly(subscription: Account["subscription"]): boolean {
  return subscription?.status === "paused" || subscription?.status === "canceled";
}

// ---------------------------------------------------------------------
// Dates (affichage en heure de Paris)
// ---------------------------------------------------------------------
export function formatDate(iso: string | null, locale: Locale): string {
  if (!iso) return "—";
  return formatLocaleDate(locale, iso, { dateStyle: "medium" });
}

export function formatDateTime(iso: string | null, locale: Locale): string {
  if (!iso) return "—";
  return formatLocaleDateTime(locale, iso, { dateStyle: "short", timeStyle: "short" });
}

export function daysSince(iso: string | null, now: number): number | null {
  if (!iso) return null;
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000));
}

export function lastVisitLabel(iso: string | null, now: number, t: Translator<"common">): string {
  const days = daysSince(iso, now);
  if (days === null) return t("labels.neverVisited");
  if (days === 0) return t("labels.today");
  if (days === 1) return t("labels.yesterday");
  return t("labels.daysAgo", { count: days });
}

export function percent(rate: number | null, locale: Locale): string {
  return rate === null ? "—" : formatNumber(locale, Math.round(rate * 100) / 100, { style: "percent" });
}

// Période de l'accueil : jusqu'à la fin de la minute en cours (le tampon donné à l'instant est
// compté), arrondie à la minute pour que l'adresse reste stable d'un rendu à l'autre.
export function overviewPeriod(now: number, days: number): { from: Date; to: Date } {
  const to = new Date(Math.ceil((now + 1) / 60_000) * 60_000);
  return { from: new Date(to.getTime() - days * 86_400_000), to };
}

// Numéro français lisible (« +33 6 12 34 56 78 ») ; les autres pays restent au format E.164.
export function formatPhone(e164: string): string {
  const fr = /^\+33(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(e164);
  return fr ? `+33 ${fr.slice(1).join(" ")}` : e164;
}

// Différences seulement : le serveur refuse un PATCH vide et n'enregistre que ce qui change.
export function changedFields<T extends Record<string, unknown>>(before: T, after: T): Partial<T> {
  const changes: Partial<T> = {};
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changes[key] = after[key];
  }
  return changes;
}
