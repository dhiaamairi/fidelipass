// Page d'accueil : les cartes montrées existent dans la bibliothèque, les messages affichés sont
// bien remplis, et les textes tiennent dans la mise en page prévue.
import { describe, expect, it } from "vitest";
import { FAQ, HERO_CARDS, JOURNEY, MORE_CARDS, NOTICES, SHOWCASE, STATS, templateDesign, TRADES, WEEKLY_REPORT } from "@/components/home/content";
import { JOURNEY_STAGES, journeyAt, sectionProgress } from "@/components/home/journey";
import { cardDesignSchema } from "@/lib/card-design/schema";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { AUTOMATION_KINDS, PRO_AUTOMATIONS } from "@/lib/automations/settings";
import { planHas } from "@/lib/billing/plans";

describe("contenu de la page d'accueil", () => {
  it("chaque carte montrée est un vrai modèle de la bibliothèque, dans un état possible", () => {
    const ids = new Set(CARD_TEMPLATES.map((t) => t.id));
    for (const card of [...SHOWCASE, ...MORE_CARDS]) {
      expect(ids.has(card.template), card.template).toBe(true);
      expect(cardDesignSchema.safeParse(templateDesign(card.template)).success, card.template).toBe(true);
      expect(card.state.balance, card.template).toBeGreaterThanOrEqual(0);
      expect(card.state.balance, card.template).toBeLessThan(card.state.goal);
    }
    expect(new Set([...SHOWCASE, ...MORE_CARDS].map((c) => c.template)).size).toBe(SHOWCASE.length + MORE_CARDS.length);
    expect(SHOWCASE).toContain(HERO_CARDS.front);
    expect(SHOWCASE).toContain(HERO_CARDS.back);
  });

  it("les messages repris de messages/fr.json sont entièrement remplis", () => {
    const texts = [...NOTICES.flatMap((n) => [n.header, n.body]), WEEKLY_REPORT.subject, JOURNEY.welcome.body, JOURNEY.reward.body];
    for (const text of texts) {
      expect(text, text).not.toMatch(/\{\w+\}/);
      expect(text.trim().length, text).toBeGreaterThan(0);
    }
    expect(WEEKLY_REPORT.subject).toContain("Café du Centre");
  });

  it("chaque message automatique est présenté, avec la bonne offre", () => {
    expect(NOTICES.map((n) => n.kind).filter((k) => k !== "campaign").sort()).toEqual([...AUTOMATION_KINDS].sort());
    for (const notice of NOTICES) {
      const pro = notice.kind === "campaign" ? !planHas("essential", "campaigns") : PRO_AUTOMATIONS.includes(notice.kind);
      expect(Boolean(notice.pro), notice.title).toBe(pro);
    }
  });

  it("les métiers du grand titre tiennent sur une ligne, les blocs de chiffres remplissent la grille", () => {
    expect(TRADES.length).toBeGreaterThan(1);
    for (const trade of TRADES) expect(trade, trade).toMatch(/^[a-zà-ÿ]{1,12}$/);
    expect(STATS).toHaveLength(6); // 3 × 2 sur ordinateur
    expect(STATS.filter((s) => s.tone === "warm")).toHaveLength(1);
  });

  it("questions fréquentes : questions uniques, chacune avec sa réponse", () => {
    expect(new Set(FAQ.map((f) => f.q)).size).toBe(FAQ.length);
    for (const item of FAQ) {
      expect(item.q.endsWith("?"), item.q).toBe(true);
      expect(item.a.length, item.q).toBeGreaterThan(40);
    }
  });
});

describe("parcours de la carte au défilement", () => {
  const goal = JOURNEY.card.state.goal;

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

  it("une étape de texte par étape du parcours, et le vrai message d'Apple Wallet", () => {
    expect(JOURNEY.steps.map((s) => s.stage)).toEqual(JOURNEY_STAGES);
    expect(JOURNEY.stampMessage).toContain("%@");
  });
});
