// Tableau de bord côté navigateur : types renvoyés par /api/v1/dashboard/*, libellés et règles
// d'affichage (sans réseau, testables).
import type { Automations, AutomationKind } from "@/lib/automations/settings";
import type { Feature } from "@/lib/billing/plans";
import { INTL_LOCALES, type Locale } from "@/lib/i18n/config";
import { formatDate as formatLocaleDate, formatDateTime as formatLocaleDateTime, formatNumber } from "@/lib/i18n/format";
import type { Translator } from "@/lib/i18n/translator";
import type { CardDesign } from "@/lib/card-design/schema";
import type { BonusRule } from "@/lib/loyalty/bonus";
import type { Integration } from "@/lib/system/integrations";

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
  // Essai gratuit commencé à l'inscription ; null dès qu'une offre est choisie (abonnement Stripe).
  trial: { endsAt: string; expired: boolean } | null;
  suspended?: boolean; // bloqué par l'administrateur de la plateforme : lecture seule
  // Offre en vigueur (sans abonnement : Pro) et ce qu'elle comprend.
  plan: Plan;
  features: Feature[];
  staffLimit: number | null;
  integrations: Record<Integration, boolean>;
};

// Services extérieurs, dans l'ordre d'affichage (sans importer lib/system/integrations, réservé au
// serveur) ; ce que chacun rend possible et qui le fournit : dashboard.json, settings.integrations.
export const INTEGRATIONS: Integration[] = ["apple_wallet", "google_wallet", "web_push", "scheduler", "email", "sms", "payments"];

export function walletConfigured(account: Pick<Account, "integrations">): boolean {
  return account.integrations.apple_wallet || account.integrations.google_wallet;
}

export type { Feature };

export type Overview = {
  period: { from: string; to: string };
  customers: { total: number; new: number };
  visits: number;
  rewards: number;
  returnRate30d: number | null;
  revenue: { total: number; visitsWithAmount: number; averageBasket: number | null } | null; // euros ; null hors offre Pro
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
export type CustomerPage = { items: CustomerListItem[]; nextCursor: string | null; counts: Record<Segment, number> | null };

export type CustomerDetail = {
  id: string;
  firstName: string;
  phoneE164: string;
  email: string | null;
  emailOptOutAt: string | null; // désinscrit des e-mails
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
  referralEnabled: boolean; // option : parrainage
  referralBonus: number; // tampons ou points offerts au parrain et au filleul
  askAmount: boolean; // option : montant facultatif au comptoir (tampons)
  cooldownMinutes: number;
  maxPerDay: number;
  rewardLabel: string;
  design: CardDesign;
  bonusRules: BonusRule[];
};

export type { BonusRule };

export type StaffMember = { id: string; name: string; role: StaffRole; storeId: string | null; active: boolean; createdAt: string };
// Offre limitée (lib/loyalty/offers.ts), dates en ISO.
export type DashboardOffer = {
  id: string;
  title: string;
  details: string | null;
  startsAt: string;
  endsAt: string;
  oncePerCustomer: boolean;
  stoppedAt: string | null;
  uses: number;
};

// lat/lng : position de la boutique (rappel près de la boutique sur la carte Apple Wallet).
export type Store = { id: string; name: string; address: string | null; lat: number | null; lng: number | null; createdAt: string };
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
export type Segment = "all" | "new" | "loyal" | "near_reward" | "reward_ready" | "at_risk" | "lapsed";

// Groupes de clients (mêmes définitions que lib/dashboard/segments.ts) ; libellés : segments.<id>.
export const SEGMENTS: readonly Segment[] = ["all", "new", "loyal", "near_reward", "reward_ready", "at_risk", "lapsed"];

export function segmentLabel(segment: Segment, t: Translator<"dashboard">): string {
  return t(`segments.${segment}.label`);
}

export function segmentHint(segment: Segment, t: Translator<"dashboard">): string {
  return t(`segments.${segment}.hint`);
}

export type AutomationsResponse = { settings: Automations; plan: Plan; locked: AutomationKind[] };
export type { AutomationKind, Automations };

export type DashboardAlert = {
  kind: "card_volume" | "staff_volume" | "pin_locks" | "voids" | "high_amount" | "otp_spike" | "revoked_device" | "checkin_rejects";
  severity: "high" | "medium";
  at: string;
  count: number;
  customer?: { id: string; firstName: string };
  staff?: { id: string; name: string };
  device?: { id: string; label: string | null };
  amount?: number;
  average?: number;
};
export type AlertsResponse = { days: number; alerts: DashboardAlert[] };

// Texte d'une alerte : ce qui s'est passé, puis quoi faire.
export function alertText(alert: DashboardAlert, t: Translator<"dashboard">): { title: string; advice: string } {
  const customer = alert.customer?.firstName ?? t("alerts.someCustomer");
  const staff = alert.staff?.name ?? t("alerts.someStaff");
  const label = alert.device?.label ?? null;
  const vars = { count: alert.count, customer, staff, label: label ?? "", average: alert.average ?? 0, amount: alert.amount ?? 0 };
  const kind = alert.kind;
  if (kind === "pin_locks" || kind === "revoked_device") {
    return { title: t(label ? `alerts.kinds.${kind}.titleNamed` : `alerts.kinds.${kind}.title`, vars), advice: t(`alerts.kinds.${kind}.advice`, vars) };
  }
  return { title: t(`alerts.kinds.${kind}.title`, vars), advice: t(`alerts.kinds.${kind}.advice`, vars) };
}

export type CampaignSummary = {
  id: string;
  kind: string; // broadcast | winback | birthday
  segment: string;
  header: string;
  body: string;
  createdAt: string;
  sentAt: string | null;
  recipients: number;
  returned: number;
};

export type CampaignOverview = {
  quota: { limit: number; used: number; nextSlotAt: string | null };
  audience: Partial<Record<Segment, number>>;
  returnDays: number;
  campaigns: CampaignSummary[];
};

export type HistoryItem = {
  id: string;
  createdAt: string;
  type: "earn" | "redeem" | "adjust";
  delta: number;
  amount: number | null;
  method: string;
  reason: string | null;
  voided: boolean;
  customer: { id: string; firstName: string; deleted: boolean };
  staffName: string | null;
  storeName: string | null;
  deviceLabel: string | null;
};

export type HistoryPage = { items: HistoryItem[]; nextCursor: string | null };

// Anniversaire rangé sans l'année (en 2000) : on n'affiche que le jour et le mois.
export function formatBirthday(date: string | null, locale: Locale): string {
  if (!date) return "—";
  const [, month, day] = date.split("-").map(Number);
  if (!month || !day) return "—";
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, month - 1, day)));
}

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

export function planPitch(plan: Plan, t: Translator<"common">): string {
  return t(`offers.pitch.${plan}`);
}

// Contenu des offres (dossier initial §4), même découpage que lib/billing/plans.ts.
// Libellés : offers.features.<id> ; « unlimited » : offers.unlimited.
export const PLAN_FEATURES: { id: string; essential: boolean | number | "unlimited"; pro: boolean | number | "unlimited" }[] = [
  { id: "wallet", essential: true, pro: true },
  { id: "counter", essential: true, pro: true },
  { id: "poster", essential: true, pro: true },
  { id: "bonus", essential: true, pro: true },
  { id: "messages", essential: true, pro: true },
  { id: "stats", essential: true, pro: true },
  { id: "staff", essential: 3, pro: "unlimited" },
  { id: "segments", essential: false, pro: true },
  { id: "campaigns", essential: false, pro: true },
  { id: "referral", essential: false, pro: true },
  { id: "revenue", essential: false, pro: true },
  { id: "reviews", essential: false, pro: true },
  { id: "offers", essential: false, pro: true },
  { id: "giftCards", essential: false, pro: true },
  { id: "alerts", essential: false, pro: true },
  { id: "checkin", essential: false, pro: true },
];

export function planFeatureLabel(id: string, t: Translator<"common">): string {
  return t.dynamic(`offers.features.${id}`) ?? id;
}

// Ce que chaque offre apporte, en phrases courtes (page d'accueil et page Abonnement). Même
// découpage que lib/billing/plans.ts ; le tableau PLAN_FEATURES détaille la comparaison.
export const PLAN_HIGHLIGHTS: Record<Plan, readonly string[]> = {
  essential: ["customers", "wallet", "counter", "editor", "bonus", "messages", "stats", "staff"],
  pro: ["campaigns", "offers", "giftCards", "segments", "referral", "reviews", "revenue", "alerts", "checkin", "staff"],
};

export function planHighlights(plan: Plan, t: Translator<"common">): { intro: string; items: string[] } {
  return {
    intro: t(`offers.highlights.${plan}.intro`),
    items: PLAN_HIGHLIGHTS[plan].map((id) => t.dynamic(`offers.highlights.${plan}.items.${id}`, { count: 3 }) ?? id),
  };
}

// Économie de l'abonnement annuel par rapport à 12 mois au tarif mensuel (en euros HT).
export function yearlySaving(plan: { month: number; year: number }): number {
  return plan.month * 12 - plan.year;
}

export function hasFeature(account: Pick<Account, "features">, feature: Feature): boolean {
  return account.features.includes(feature);
}

export function subscriptionLabel(subscription: Account["subscription"], t: Translator<"common">, trial: Account["trial"] = null): string {
  if (!subscription) {
    if (!trial) return t("labels.noSubscription");
    return trial.expired ? t("labels.trialEnded") : t("labels.trialUntil", { date: formatDate(trial.endsAt, t.locale) });
  }
  const status: SubscriptionStatus = subscription.status;
  return t("labels.planStatus", { plan: planName(subscription.plan, t), status: t(`labels.subscriptionStatus.${status}`) });
}

// SPEC §10 : paused/canceled, ou essai terminé sans offre choisie → tableau de bord en lecture
// seule (comptoir et cartes toujours actifs).
export function isReadOnly(subscription: Account["subscription"], trial: Account["trial"] = null): boolean {
  if (!subscription) return trial?.expired ?? false;
  return subscription.status === "paused" || subscription.status === "canceled";
}

// Jours d'essai restants, arrondis au jour supérieur (« plus qu'un jour » jusqu'à la dernière heure).
export function trialDaysLeft(trial: NonNullable<Account["trial"]>, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(trial.endsAt).getTime() - now) / 86_400_000));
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
