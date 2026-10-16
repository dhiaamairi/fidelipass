// Page d'accueil : les cartes montrées existent dans la bibliothèque, les messages affichés sont
// bien remplis, et les textes tiennent dans la mise en page prévue, dans chaque langue.
import { describe, expect, it } from "vitest";
import { faq, heroCards, notices, showcase, stats, templateDesign, trades, weeklyReport } from "@/components/home/content";
import { cardDesignSchema } from "@/lib/card-design/schema";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { translator } from "@/lib/i18n/catalog";
import { LOCALES } from "@/lib/i18n/config";

describe.each(LOCALES)("contenu de la page d'accueil (%s)", (locale) => {
  const t = translator(locale, "home");

  it("chaque carte montrée est un vrai modèle de la bibliothèque, dans un état possible", () => {
    const ids = new Set(CARD_TEMPLATES.map((template) => template.id));
    const cards = showcase(t);
    for (const card of cards) {
      expect(ids.has(card.template), card.template).toBe(true);
      expect(cardDesignSchema.safeParse(templateDesign(card.template)).success, card.template).toBe(true);
      expect(card.state.balance, card.template).toBeGreaterThanOrEqual(0);
      expect(card.state.balance, card.template).toBeLessThan(card.state.goal);
    }
    expect(new Set(cards.map((c) => c.template)).size).toBe(cards.length);
    const hero = heroCards(t);
    expect(cards).toContainEqual(hero.front);
    expect(cards).toContainEqual(hero.back);
  });

  it("les messages repris des vrais gabarits sont entièrement remplis", () => {
    const report = weeklyReport(locale);
    const texts = [...notices(locale).flatMap((n) => [n.header, n.body]), report.subject];
    for (const text of texts) {
      expect(text, text).not.toMatch(/\{\w+\}/);
      expect(text.trim().length, text).toBeGreaterThan(0);
    }
    expect(report.subject).toContain(t("showcase.cafe.merchant"));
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
});
