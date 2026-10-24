// Page d'accueil : les cartes montrées existent dans la bibliothèque, les messages affichés sont
// bien remplis, et les textes tiennent dans la mise en page prévue, dans chaque langue.
import { describe, expect, it } from "vitest";
import { customMessageExample, faq, heroCards, journey, moreCards, notices, showcase, stats, templateDesign, trades, weeklyReport } from "@/components/home/content";
import { JOURNEY_STAGES, journeyAt, sectionProgress } from "@/components/home/journey";
import { cardDesignSchema } from "@/lib/card-design/schema";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { AUTOMATION_KINDS, PRO_AUTOMATIONS } from "@/lib/automations/settings";
import { planHas } from "@/lib/billing/plans";
import { translator } from "@/lib/i18n/catalog";
import { LOCALES } from "@/lib/i18n/config";

describe.each(LOCALES)("contenu de la page d'accueil (%s)", (locale) => {
  const t = translator(locale, "home");

  it("chaque carte montrée est un vrai modèle de la bibliothèque, dans un état possible", () => {
    const ids = new Set(CARD_TEMPLATES.map((template) => template.id));
    const cards = showcase(t);
    const all = [...cards, ...moreCards(t)];
    for (const card of all) {
      expect(ids.has(card.template), card.template).toBe(true);
      expect(cardDesignSchema.safeParse(templateDesign(card.template)).success, card.template).toBe(true);
      expect(card.state.balance, card.template).toBeGreaterThanOrEqual(0);
      expect(card.state.balance, card.template).toBeLessThan(card.state.goal);
    }
    expect(new Set(all.map((c) => c.template)).size).toBe(all.length);
    const hero = heroCards(t);
    expect(cards).toContainEqual(hero.front);
    expect(cards).toContainEqual(hero.back);
  });

  it("les messages repris des vrais gabarits sont entièrement remplis", () => {
    const report = weeklyReport(locale);
    const path = journey(locale);
    const texts = [...notices(locale).flatMap((n) => [n.header, n.body]), report.subject, path.welcome.body, path.reward.body];
    for (const text of texts) {
      expect(text, text).not.toMatch(/\{\w+\}/);
      expect(text.trim().length, text).toBeGreaterThan(0);
    }
    expect(report.subject).toContain(t("showcase.cafe.merchant"));
  });

  it("chaque message automatique est présenté, avec la bonne offre", () => {
    const items = notices(locale);
    expect(items.map((n) => n.kind).filter((k) => k !== "campaign").sort()).toEqual([...AUTOMATION_KINDS].sort());
    for (const notice of items) {
      // Même règle que automationAllowed (lib/automations/store.ts) pour l'offre Essentiel.
      const pro = notice.kind === "campaign" ? !planHas("essential", "campaigns") : PRO_AUTOMATIONS.includes(notice.kind) && !planHas("essential", "automations");
      expect(Boolean(notice.pro), notice.title).toBe(pro);
    }
  });

  it("exemple de message réglé : variables dans la langue, entièrement rempli une fois envoyé", () => {
    const example = customMessageExample(locale);
    expect(example.template).toMatch(/\{\w+\}/);
    expect(example.filled).not.toMatch(/\{\w+\}/);
    expect(example.filled).toContain(example.firstName);
  });

  it("les métiers du grand titre tiennent sur une ligne, les blocs de chiffres remplissent la grille", () => {
    const words = trades(t);
    expect(words.length).toBeGreaterThan(1);
    for (const trade of words) expect(trade, trade).toMatch(/^[\p{L}' ]{1,14}$/u);
    expect(stats(t)).toHaveLength(6); // 3 × 2 sur ordinateur
    expect(stats(t).filter((s) => s.tone === "warm")).toHaveLength(1);
  });

  it("questions fréquentes : questions uniques, chacune avec sa réponse", () => {
    const items = faq(t);
    expect(new Set(items.map((f) => f.q)).size).toBe(items.length);
    for (const item of items) {
      expect(item.q.endsWith("?"), item.q).toBe(true);
      expect(item.a.length, item.q).toBeGreaterThan(40);
    }
  });

  it("parcours : une étape de texte par étape, et le vrai message d'Apple Wallet", () => {
    const path = journey(locale);
    expect(path.steps.map((s) => s.stage)).toEqual(JOURNEY_STAGES);
    expect(path.stampMessage).toContain("%@");
  });
});

describe("parcours de la carte au défilement", () => {
  const goal = journey("fr").card.state.goal;

  it("inscription, puis un tampon après l'autre, puis la récompense", () => {
    expect(journeyAt(0, goal)).toEqual({ stage: "welcome", balance: 0 });
    expect(journeyAt(1, goal)).toEqual({ stage: "reward", balance: goal });
    const balances = Array.from({ length: 101 }, (_, i) => journeyAt(i / 100, goal).balance);
    // Jamais de retour en arrière, jamais de saut de plus d'un tampon, chaque tampon apparaît.
    for (let i = 1; i < balances.length; i++) {
      expect(balances[i]! - balances[i - 1]!).toBeGreaterThanOrEqual(0);
      expect(balances[i]! - balances[i - 1]!).toBeLessThanOrEqual(1);
    }
    expect(new Set(balances)).toEqual(new Set(Array.from({ length: goal + 1 }, (_, n) => n)));
    // Valeurs hors limites (défilement élastique) : bornées.
    expect(journeyAt(-0.3, goal).stage).toBe("welcome");
    expect(journeyAt(1.4, goal).stage).toBe("reward");
    expect(journeyAt(Number.NaN, goal).stage).toBe("welcome");
  });

  it("progression de la section : 0 en haut, 1 en bas, bornée", () => {
    expect(sectionProgress(200, 3000, 900)).toBe(0); // pas encore atteinte
    expect(sectionProgress(0, 3000, 900)).toBe(0);
    expect(sectionProgress(-1050, 3000, 900)).toBe(0.5);
    expect(sectionProgress(-2100, 3000, 900)).toBe(1);
    expect(sectionProgress(-5000, 3000, 900)).toBe(1);
    expect(sectionProgress(-10, 800, 900)).toBe(1); // section plus courte que l'écran
  });
});
