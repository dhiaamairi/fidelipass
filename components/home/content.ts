// Contenu de la page d'accueil, dans la langue de la page. Les cartes montrées sont de vrais
// modèles de la bibliothèque et les messages sont ceux que FidéliPass envoie réellement
// (messages/<langue>/notifications.json) : la vitrine ne promet que ce que le produit fait.
import type { CardState } from "@/lib/card-design/render";
import { DEFAULT_DESIGN, type CardDesign } from "@/lib/card-design/schema";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { defaultAutomations, type AutomationKind } from "@/lib/automations/settings";
import { translator } from "@/lib/i18n/catalog";
import type { Locale } from "@/lib/i18n/config";
import type { Translator } from "@/lib/i18n/translator";
import { unitsIn } from "@/lib/messaging/templates";
import { fillMessage, localizeTokens, type MessageContext } from "@/lib/messaging/tokens";
import type { JourneyStage } from "./journey";

type T = Translator<"home">;

// Métiers qui défilent dans le grand titre (« … pour les barbiers »). Le premier est celui
// affiché sans JavaScript et avec « Réduire les animations ».
export function trades(t: T): string[] {
  return t("hero.trades").split("|");
}

// Carte d'exemple réduite à ce qu'affiche une carte (bandeau défilant, mosaïque).
export type MiniCardData = { template: string; merchant: string; firstName: string; reward: string; state: CardState };

export type ShowcaseCard = MiniCardData & {
  title: string;
  text: string;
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

// Seconde rangée du bandeau qui défile : d'autres métiers, d'autres modèles de la bibliothèque.
const MORE_STATES = {
  glacier: { type: "stamps", balance: 5, goal: 8 },
  spa: { type: "stamps", balance: 3, goal: 6 },
  "bubble-tea": { type: "stamps", balance: 6, goal: 9 },
  librairie: { type: "points", balance: 70, goal: 100 },
  garage: { type: "stamps", balance: 2, goal: 5 },
  cupcakes: { type: "stamps", balance: 7, goal: 10 },
  coiffure: { type: "stamps", balance: 3, goal: 8 },
  pressing: { type: "stamps", balance: 6, goal: 10 },
} as const satisfies Record<string, CardState>;

export function moreCards(t: T): MiniCardData[] {
  return (Object.keys(MORE_STATES) as (keyof typeof MORE_STATES)[]).map((id) => ({
    template: id,
    merchant: t(`moreCards.${id}.merchant`),
    firstName: t(`moreCards.${id}.firstName`),
    reward: t(`moreCards.${id}.reward`),
    state: MORE_STATES[id],
  }));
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

// kind : l'automatisation (ou la campagne) qui envoie ce message ; pro : réservé à l'offre Pro,
// comme le veut le code (PRO_AUTOMATIONS, fonction « campaigns »), vérifié par les tests.
export type WalletNotice = { kind: AutomationKind | "campaign"; header: string; body: string; title: string; text: string; pro?: boolean };

// Vrais messages Wallet (textes proposés des automatisations), remplis pour le café d'exemple.
function exampleMessages(locale: Locale) {
  const t = translator(locale, "home");
  const example: MessageContext = { firstName: "Léa", merchant: t("showcase.cafe.merchant"), reward: t("showcase.cafe.reward"), type: "stamps", balance: 1, goal: 8 };
  const auto = defaultAutomations(locale);
  const notice = (message: { header: string; body: string }, balance: number) => ({
    header: fillMessage(message.header, { ...example, balance }, unitsIn(locale)),
    body: fillMessage(message.body, { ...example, balance }, unitsIn(locale)),
  });
  return { t, auto, notice, example };
}

export function notices(locale: Locale): WalletNotice[] {
  const { t, auto, notice } = exampleMessages(locale);
  const campaign = { header: t("messages.campaignHeader"), body: t("messages.campaignBody") };
  return [
    { kind: "welcome", ...notice(auto.welcome, 1), title: t("messages.welcomeTitle"), text: t("messages.welcomeText") },
    { kind: "near_reward", ...notice(auto.near_reward, 7), title: t("messages.nearRewardTitle"), text: t("messages.nearRewardText"), pro: true },
    { kind: "reward", ...notice(auto.reward, 8), title: t("messages.rewardTitle"), text: t("messages.rewardText") },
    { kind: "birthday", ...notice(auto.birthday, 3), title: t("messages.birthdayTitle"), text: t("messages.birthdayText"), pro: true },
    { kind: "winback", ...notice(auto.winback, 5), title: t("messages.winbackTitle"), text: t("messages.winbackText"), pro: true },
    { kind: "campaign", ...notice(campaign, 4), title: t("messages.campaignTitle"), text: t("messages.campaignText"), pro: true },
  ];
}

// Exemple de message réglé par le patron : le texte avec ses variables, puis ce qu'il devient.
export function customMessageExample(locale: Locale): { template: string; filled: string; firstName: string } {
  const { t, example } = exampleMessages(locale);
  const template = localizeTokens(t("messages.customExample"), locale);
  return { template, filled: fillMessage(template, { ...example, balance: 7 }, unitsIn(locale)), firstName: example.firstName };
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

// Ordre d'affichage : les deux questions ajoutées avec les offres (q7, q8) viennent en 3e et 4e.
export function faq(t: T): Question[] {
  return ([1, 2, 7, 8, 3, 4, 5, 6] as const).map((n) => ({ q: t(`questions.q${n}`), a: t(`questions.a${n}`) }));
}

// Parcours d'une carte au défilement : les étapes (texte de gauche) et les vrais messages que la
// carte reçoit (bienvenue et récompense de Google Wallet, compteur d'Apple Wallet).
export function journey(locale: Locale) {
  const { t, auto, notice } = exampleMessages(locale);
  const stages: JourneyStage[] = ["welcome", "stamps", "reward"];
  return {
    card: showcaseCard("cafe", t),
    steps: stages.map((stage) => ({ stage, title: t(`journey.${stage}Title`), text: t(`journey.${stage}Text`) })),
    welcome: notice(auto.welcome, 1),
    reward: notice(auto.reward, 8),
    stampMessage: translator(locale, "notifications")("pass.balanceChanged"),
  };
}
