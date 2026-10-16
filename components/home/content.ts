// Contenu de la page d'accueil, dans la langue de la page. Les cartes montrées sont de vrais
// modèles de la bibliothèque et les messages sont ceux que FidéliPass envoie réellement
// (messages/<langue>/notifications.json) : la vitrine ne promet que ce que le produit fait.
import type { CardState } from "@/lib/card-design/render";
import { DEFAULT_DESIGN, type CardDesign } from "@/lib/card-design/schema";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { translator } from "@/lib/i18n/catalog";
import type { Locale } from "@/lib/i18n/config";
import type { Translator } from "@/lib/i18n/translator";
import { renderMessage, unitLabel } from "@/lib/messaging/templates";

type T = Translator<"home">;

// Métiers qui défilent dans le grand titre (« … pour les barbiers »). Le premier est celui
// affiché sans JavaScript et avec « Réduire les animations ».
export function trades(t: T): string[] {
  return t("hero.trades").split("|");
}

export type ShowcaseCard = {
  template: string; // identifiant d'un modèle de CARD_TEMPLATES
  title: string;
  text: string;
  merchant: string;
  firstName: string;
  reward: string;
  state: CardState;
};

const SHOWCASE_STATES = {
  barbier: { type: "stamps", balance: 7, goal: 10 },
  cafe: { type: "stamps", balance: 4, goal: 8 },
  pizzeria: { type: "stamps", balance: 5, goal: 8 },
  onglerie: { type: "stamps", balance: 3, goal: 6 },
  boulangerie: { type: "stamps", balance: 6, goal: 10 },
  sushi: { type: "stamps", balance: 2, goal: 8 },
  fleuriste: { type: "stamps", balance: 4, goal: 6 },
  primeur: { type: "points", balance: 60, goal: 100 },
} as const satisfies Record<string, CardState>;

type ShowcaseId = keyof typeof SHOWCASE_STATES;

function showcaseCard(id: ShowcaseId, t: T): ShowcaseCard {
  return {
    template: id,
    title: t(`showcase.${id}.title`),
    text: t(`showcase.${id}.text`),
    merchant: t(`showcase.${id}.merchant`),
    firstName: t(`showcase.${id}.firstName`),
    reward: t(`showcase.${id}.reward`),
    state: SHOWCASE_STATES[id],
  };
}

export function showcase(t: T): ShowcaseCard[] {
  return (Object.keys(SHOWCASE_STATES) as ShowcaseId[]).map((id) => showcaseCard(id, t));
}

// Les deux téléphones de la grande carte noire.
export function heroCards(t: T): { front: ShowcaseCard; back: ShowcaseCard } {
  return { front: showcaseCard("barbier", t), back: showcaseCard("cafe", t) };
}

export function templateDesign(id: string): CardDesign {
  return CARD_TEMPLATES.find((template) => template.id === id)?.design ?? DEFAULT_DESIGN;
}

export type Stat = { value: string; title: string; text: string; tone: "dark" | "light" | "warm" };

// Faits du produit, et un seul chiffre extérieur, avec sa source.
const STAT_TONES = { s1: "dark", s2: "light", s3: "dark", s4: "light", s5: "dark", s6: "warm" } as const;

export function stats(t: T): Stat[] {
  return (Object.keys(STAT_TONES) as (keyof typeof STAT_TONES)[]).map((id) => ({
    value: t(`stats.${id}.value`),
    title: t(`stats.${id}.title`),
    text: t(`stats.${id}.text`),
    tone: STAT_TONES[id],
  }));
}

export type WalletNotice = { header: string; body: string; title: string; text: string };

// Messages Wallet réels, remplis pour le café d'exemple de la vitrine.
export function notices(locale: Locale): WalletNotice[] {
  const t = translator(locale, "home");
  const example = { merchant: t("showcase.cafe.merchant"), reward: t("showcase.cafe.reward"), goal: "8", unit: unitLabel("stamps", 8, locale) };
  const message = (key: Parameters<typeof renderMessage>[0], vars: Record<string, string> = example) => renderMessage(key, vars, locale);
  return [
    { header: message("welcomeHeader"), body: message("welcomeBody"), title: t("messages.welcomeTitle"), text: t("messages.welcomeText") },
    { header: message("rewardHeader"), body: message("rewardBody"), title: t("messages.rewardTitle"), text: t("messages.rewardText") },
    {
      header: message("winbackHeader"),
      body: message("winbackBody", { ...example, balance: "5", goal: "8" }),
      title: t("messages.winbackTitle"),
      text: t("messages.winbackText"),
    },
    { header: message("redeemHeader"), body: message("redeemBody"), title: t("messages.thanksTitle"), text: t("messages.thanksText") },
  ];
}

// Rapport du lundi (email au patron), avec l'objet réellement envoyé.
export function weeklyReport(locale: Locale) {
  const t = translator(locale, "home");
  const subject = translator(locale, "notifications")("email.weekly_report.subject", { merchant: t("showcase.cafe.merchant"), visits: "48" });
  return {
    subject,
    lines: [
      { label: t("messages.reportVisits"), value: "48", hint: t("messages.reportVisitsHint") },
      { label: t("messages.reportNew"), value: "9", hint: "" },
      { label: t("messages.reportRewards"), value: "5", hint: "" },
      { label: t("messages.reportReturned"), value: "3", hint: "" },
      { label: t("messages.reportToRemind"), value: "7", hint: t("messages.reportToRemindHint") },
    ],
  };
}

export type Question = { q: string; a: string };

export function faq(t: T): Question[] {
  return ([1, 2, 3, 4, 5, 6] as const).map((n) => ({ q: t(`questions.q${n}`), a: t(`questions.a${n}`) }));
}
