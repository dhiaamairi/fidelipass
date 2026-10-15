// Tableau de bord côté navigateur : types renvoyés par /api/v1/dashboard/*, libellés et règles
// d'affichage (sans réseau, testables).
import type { Automations, AutomationKind } from "@/lib/automations/settings";
import type { Feature } from "@/lib/billing/plans";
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
  // Offre en vigueur (sans abonnement : Pro) et ce qu'elle comprend.
  plan: Plan;
  features: Feature[];
  staffLimit: number | null;
  integrations: Record<Integration, boolean>;
};

// Services extérieurs : ce que chacun rend possible, et qui le fournit (compte à créer).
export const INTEGRATION_INFO: Record<Integration, { name: string; enables: string; provider: string }> = {
  apple_wallet: { name: "Apple Wallet", enables: "Carte dans l'iPhone, notifications sur l'écran verrouillé", provider: "Compte Apple Developer (certificat de carte)" },
  google_wallet: { name: "Google Wallet", enables: "Carte dans Android, notifications", provider: "Compte Google Wallet (émetteur) et compte de service Google Cloud" },
  scheduler: { name: "Tâches planifiées", enables: "Anniversaire, relance des absents, rapport du lundi, contrôle des soldes", provider: "Inngest (offre gratuite), relié au site" },
  email: { name: "E-mails", enables: "Rapport du lundi, messages sur l'abonnement", provider: "Brevo (clé d'API)" },
  sms: { name: "SMS", enables: "Code pour retrouver sa carte (« J'ai déjà une carte »)", provider: "Brevo (clé d'API SMS et crédits)" },
  payments: { name: "Paiement en ligne", enables: "Essai de 30 jours, abonnement mensuel ou annuel, factures", provider: "Stripe (clés, prix des deux offres, webhook)" },
};

// Ordre d'affichage (sans importer lib/system/integrations, réservé au serveur).
export const INTEGRATIONS = Object.keys(INTEGRATION_INFO) as Integration[];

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
  bonusRules: BonusRule[];
};

export type { BonusRule };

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
export type Segment = "all" | "new" | "loyal" | "near_reward" | "reward_ready" | "at_risk" | "lapsed";

// Groupes de clients (mêmes définitions que lib/dashboard/segments.ts).
export const SEGMENT_OPTIONS: { id: Segment; label: string; hint: string }[] = [
  { id: "all", label: "Tous", hint: "Tous vos clients." },
  { id: "new", label: "Nouveaux", hint: "Inscrits depuis moins de 30 jours." },
  { id: "loyal", label: "Fidèles", hint: "Venus au moins 3 jours différents ces 90 derniers jours." },
  { id: "near_reward", label: "Presque une récompense", hint: "Il leur manque peu de tampons : un petit coup de pouce." },
  { id: "reward_ready", label: "Récompense à prendre", hint: "Leur récompense les attend : rappelez-la-leur." },
  { id: "at_risk", label: "À risque", hint: "Pas venus depuis 30 jours : donnez-leur une raison de revenir." },
  { id: "lapsed", label: "Perdus de vue", hint: "Pas venus depuis 60 jours ou plus." },
];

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
export function alertText(alert: DashboardAlert): { title: string; advice: string } {
  const device = alert.device?.label ? `La tablette « ${alert.device.label} »` : "Une tablette";
  switch (alert.kind) {
    case "card_volume":
      return {
        title: `Carte de ${alert.customer?.firstName ?? "un client"} : ${alert.count} opérations en 24 h`,
        advice: "Vérifiez l'historique de ce client : une carte créditée en boucle est souvent une erreur ou un abus.",
      };
    case "staff_volume":
      return {
        title: `${alert.staff?.name ?? "Un employé"} a donné ${alert.count} tampons en 7 jours`,
        advice: `Plus de 3 fois la moyenne des autres employés (${alert.average ?? 0}). Regardez à qui ils ont été donnés.`,
      };
    case "voids":
      return { title: `${alert.staff?.name ?? "Un employé"} a annulé ${alert.count} opérations en 7 jours`, advice: "Des annulations répétées méritent une explication." };
    case "pin_locks":
      return {
        title: `${device} a été bloquée ${alert.count === 1 ? "une fois" : `${alert.count} fois`} (PIN faux)`,
        advice: "Cinq PIN faux bloquent la tablette 15 minutes. Si ce n'est pas un oubli, changez les PIN de l'équipe.",
      };
    case "revoked_device":
      return { title: `${device}, révoquée, essaie encore de se connecter`, advice: "Elle ne peut plus rien faire. Si elle a été volée, gardez-la révoquée." };
    case "high_amount":
      return {
        title: `Passage de ${(alert.amount ?? 0).toLocaleString("fr-FR")} € sur la carte de ${alert.customer?.firstName ?? "un client"}`,
        advice: "Montant inhabituel : vérifiez qu'il ne s'agit pas d'une faute de frappe.",
      };
    case "checkin_rejects":
      return {
        title: `${alert.count} demandes par QR du comptoir refusées en 24 h`,
        advice: "Un QR photographié et partagé ? Il change toutes les 30 secondes : refusez les demandes de clients absents.",
      };
    case "otp_spike":
      return {
        title: `${alert.count} codes SMS envoyés en 24 h`,
        advice: `D'habitude : ${alert.average ?? 0} par jour. Beaucoup de demandes d'un coup peuvent être un abus.`,
      };
  }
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
export function formatBirthday(date: string | null): string {
  if (!date) return "—";
  const [, month, day] = date.split("-").map(Number);
  if (!month || !day) return "—";
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, month - 1, day)));
}

export const ROLE_LABELS: Record<StaffRole, string> = { owner: "Patron", manager: "Manager", staff: "Employé" };

// Tarifs de SPEC §10 (HT). Le contenu de chaque offre reste à définir par FidéliPass.
export const PLANS: { id: Plan; name: string; month: number; year: number; pitch: string }[] = [
  { id: "essential", name: "Essentiel", month: 29, year: 288, pitch: "La carte de fidélité digitale, simplement." },
  { id: "pro", name: "Pro", month: 49, year: 468, pitch: "Pour faire revenir vos clients, automatiquement." },
];

// Contenu des offres (dossier initial §4), même découpage que lib/billing/plans.ts.
export const PLAN_FEATURES: { label: string; essential: boolean | string; pro: boolean | string }[] = [
  { label: "Carte Apple Wallet, Google Wallet et web", essential: true, pro: true },
  { label: "Comptoir : scan, recherche par téléphone, PIN par employé", essential: true, pro: true },
  { label: "Affiche QR d'inscription, éditeur de carte", essential: true, pro: true },
  { label: "Règles bonus (double tampon)", essential: true, pro: true },
  { label: "Messages de bienvenue et de récompense", essential: true, pro: true },
  { label: "Statistiques et historique", essential: true, pro: true },
  { label: "Employés", essential: "3", pro: "Illimités" },
  { label: "Groupes de clients (fidèles, à risque…)", essential: false, pro: true },
  { label: "Campagnes (2 par semaine)", essential: false, pro: true },
  { label: "Automatisations : presque là, anniversaire, relance", essential: false, pro: true },
  { label: "Alertes de sécurité", essential: false, pro: true },
  { label: "QR code du comptoir : le client scanne, l'employé valide", essential: false, pro: true },
];

// Ce que chaque offre apporte, en phrases courtes (page d'accueil et page Abonnement). Même
// découpage que lib/billing/plans.ts ; le tableau PLAN_FEATURES détaille la comparaison.
export const PLAN_HIGHLIGHTS: Record<Plan, { intro: string; items: string[] }> = {
  essential: {
    intro: "Compris :",
    items: [
      "Clients et cartes illimités",
      "Carte Apple Wallet, Google Wallet ou web, sans application",
      "Comptoir sur tablette ou téléphone, un PIN par employé, même sans internet",
      "Éditeur de carte et affiche QR à imprimer",
      "Double tampon certains jours ou à certaines heures",
      "Messages de bienvenue et de récompense",
      "Statistiques, historique et rapport chaque lundi",
      "Jusqu'à 3 employés",
    ],
  },
  pro: {
    intro: "Tout Essentiel, plus :",
    items: [
      "Campagnes : 2 messages par semaine sur la carte de vos clients",
      "Automatisations : « presque là », anniversaire, relance des absents",
      "Groupes de clients : fidèles, à risque, proches d'une récompense…",
      "Alertes de sécurité : tampons en boucle, employé atypique, tablette bloquée",
      "QR code du comptoir qui change toutes les 30 s : le client scanne, l'employé valide",
      "Employés illimités",
    ],
  },
};

// Économie de l'abonnement annuel par rapport à 12 mois au tarif mensuel (en euros HT).
export function yearlySaving(plan: { month: number; year: number }): number {
  return plan.month * 12 - plan.year;
}

export function planName(plan: Plan): string {
  return PLANS.find((p) => p.id === plan)?.name ?? plan;
}

export function hasFeature(account: Pick<Account, "features">, feature: Feature): boolean {
  return account.features.includes(feature);
}

export function subscriptionLabel(subscription: Account["subscription"]): string {
  if (!subscription) return "Pas encore d'abonnement";
  const plan = PLANS.find((p) => p.id === subscription.plan)?.name ?? subscription.plan;
  const labels: Record<SubscriptionStatus, string> = {
    trialing: "essai gratuit",
    active: "actif",
    past_due: "paiement en échec",
    paused: "en pause",
    canceled: "résilié",
  };
  return `${plan} · ${labels[subscription.status]}`;
}

// SPEC §10 : paused/canceled → tableau de bord en lecture seule (comptoir et cartes toujours actifs).
export function isReadOnly(subscription: Account["subscription"]): boolean {
  return subscription?.status === "paused" || subscription?.status === "canceled";
}

// ---------------------------------------------------------------------
// Dates (affichage en heure de Paris)
// ---------------------------------------------------------------------
const PARIS = "Europe/Paris";

export function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: PARIS }).format(new Date(iso));
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: PARIS }).format(new Date(iso));
}

export function daysSince(iso: string | null, now: number): number | null {
  if (!iso) return null;
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000));
}

export function lastVisitLabel(iso: string | null, now: number): string {
  const days = daysSince(iso, now);
  if (days === null) return "Jamais venu";
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return "Hier";
  return `Il y a ${days} jours`;
}

export function percent(rate: number | null): string {
  return rate === null ? "—" : `${Math.round(rate * 100)} %`;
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
