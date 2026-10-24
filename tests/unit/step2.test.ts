// Règles bonus, variables des messages, réglages des automatisations, contenu des offres et textes
// des alertes : fonctions pures.
import { describe, expect, it } from "vitest";
import { customizedKinds, DEFAULT_AUTOMATIONS, defaultAutomations, mergeAutomations, parseAutomations } from "@/lib/automations/settings";
import { effectivePlan, planHas, STAFF_LIMIT } from "@/lib/billing/plans";
import { alertText, PLAN_FEATURES, planHighlights, type DashboardAlert } from "@/lib/client/dashboard";
import { translator } from "@/lib/i18n/catalog";
import { activeBonus, bonusMultiplier, bonusRuleSchema, describeBonusRule, localMoment, parseBonusRules, type BonusRule } from "@/lib/loyalty/bonus";
import { computeDelta, nearRewardJustReached } from "@/lib/loyalty/engine";
import { unitsIn } from "@/lib/messaging/templates";
import { countLabel, fillMessage, localizeTokens, messageTokens } from "@/lib/messaging/tokens";

const fr = translator("fr", "common");

const rule = (r: Partial<BonusRule>): BonusRule => ({ weekdays: [2], multiplier: 2, from: null, to: null, ...r });
// Mardi 13 octobre 2026, 15 h 30 à Paris (UTC+2 en été).
const tuesdayAfternoon = new Date("2026-10-13T13:30:00Z");

describe("règles bonus", () => {
  it("jour et heure lus dans le fuseau du commerce, heure d'été comprise", () => {
    expect(localMoment(tuesdayAfternoon, "Europe/Paris")).toEqual({ weekday: 2, time: "15:30" });
    // Lundi 23 h 30 à Paris = mardi en UTC : le jour du commerce compte, pas celui du serveur.
    expect(localMoment(new Date("2026-10-12T21:30:00Z"), "Europe/Paris")).toEqual({ weekday: 1, time: "23:30" });
    expect(localMoment(new Date("2026-01-13T13:30:00Z"), "Europe/Paris").time).toBe("14:30"); // UTC+1 en hiver
  });

  it("le multiplicateur le plus fort parmi les règles applicables, jamais de cumul", () => {
    const rules = [rule({ weekdays: [2], multiplier: 2 }), rule({ weekdays: [2, 3], multiplier: 3, from: "15:00", to: "16:00" })];
    expect(bonusMultiplier(rules, tuesdayAfternoon, "Europe/Paris")).toBe(3);
    expect(bonusMultiplier(rules, new Date("2026-10-13T08:00:00Z"), "Europe/Paris")).toBe(2); // 10 h : seule la première
    expect(bonusMultiplier(rules, new Date("2026-10-15T13:30:00Z"), "Europe/Paris")).toBe(1); // jeudi
    expect(bonusMultiplier([], tuesdayAfternoon, "Europe/Paris")).toBe(1);
  });

  it("plage horaire : début compris, fin exclue", () => {
    const rules = [rule({ from: "15:30", to: "17:00" })];
    expect(bonusMultiplier(rules, tuesdayAfternoon, "Europe/Paris")).toBe(2);
    expect(bonusMultiplier(rules, new Date("2026-10-13T15:00:00Z"), "Europe/Paris")).toBe(1); // 17 h pile
    expect(activeBonus(rules, tuesdayAfternoon, "Europe/Paris")).toEqual({ multiplier: 2, until: "17:00" });
  });

  it("computeDelta : tampons multipliés, points multipliés après l'arrondi", () => {
    const rules = [rule({ multiplier: 3 })];
    expect(computeDelta({ type: "stamps", pointsPerUnit: "1", bonusRules: rules }, { at: tuesdayAfternoon, timezone: "Europe/Paris" })).toBe(3);
    expect(computeDelta({ type: "points", pointsPerUnit: "1", bonusRules: rules }, { amount: 12.9, at: tuesdayAfternoon, timezone: "Europe/Paris" })).toBe(36);
    // Autre fuseau : mardi 15 h 30 à Paris est mardi 9 h 30 à New York, toujours mardi.
    expect(computeDelta({ type: "stamps", pointsPerUnit: "1", bonusRules: rules }, { at: tuesdayAfternoon, timezone: "America/New_York" })).toBe(3);
    expect(computeDelta({ type: "stamps", pointsPerUnit: "1", bonusRules: rules }, { at: new Date("2026-10-13T02:00:00Z"), timezone: "America/New_York" })).toBe(1); // lundi soir
  });

  it("validation : un jour au moins, début et fin ensemble, fin après le début, ×2 ou ×3", () => {
    expect(bonusRuleSchema.safeParse({ weekdays: [], multiplier: 2 }).success).toBe(false);
    expect(bonusRuleSchema.safeParse({ weekdays: [1], multiplier: 2, from: "14:00" }).success).toBe(false);
    expect(bonusRuleSchema.safeParse({ weekdays: [1], multiplier: 2, from: "17:00", to: "14:00" }).success).toBe(false);
    expect(bonusRuleSchema.safeParse({ weekdays: [1], multiplier: 4 }).success).toBe(false);
    expect(bonusRuleSchema.safeParse({ weekdays: [1], multiplier: 2, from: "25:00", to: "26:00" }).success).toBe(false);
    expect(bonusRuleSchema.parse({ weekdays: [5, 1, 5], multiplier: 2 })).toEqual({ weekdays: [1, 5], multiplier: 2, from: null, to: null });
  });

  it("lecture tolérante : les règles illisibles sont écartées", () => {
    expect(parseBonusRules(null)).toEqual([]);
    expect(parseBonusRules([{ weekdays: [2], multiplier: 2 }, { weekdays: [9], multiplier: 2 }, "x"])).toEqual([rule({})]);
  });

  it("description en français", () => {
    expect(describeBonusRule(rule({}), "stamps", fr)).toBe("Double tampon le mardi");
    expect(describeBonusRule(rule({ weekdays: [6, 0], multiplier: 3, from: "14:00", to: "17:30" }), "stamps", fr)).toBe("Triple tampon le samedi et dimanche de 14 h à 17 h 30");
    expect(describeBonusRule(rule({ weekdays: [0, 1, 2, 3, 4, 5, 6] }), "points", fr)).toBe("Points × 2 tous les jours");
    expect(describeBonusRule(rule({ weekdays: [1, 3, 5] }), "stamps", fr)).toBe("Double tampon le lundi, mercredi et vendredi");
    expect(describeBonusRule(rule({ weekdays: [6, 0], from: "14:00", to: "17:30" }), "stamps", translator("en", "common"))).toBe(
      "Double stamp on Saturday and Sunday from 14:00 to 17:30",
    );
    expect(describeBonusRule(rule({}), "points", translator("de", "common"))).toBe("Punkte × 2 am Dienstag");
  });
});

describe("« presque là »", () => {
  it("tampons : au passage à un tampon de l'objectif, pas au-delà", () => {
    expect(nearRewardJustReached("stamps", 8, 9, 10)).toBe(true);
    expect(nearRewardJustReached("stamps", 9, 10, 10)).toBe(false); // récompense : autre message
    expect(nearRewardJustReached("stamps", 7, 9, 10)).toBe(true); // double tampon : seuil franchi
    expect(nearRewardJustReached("stamps", 7, 10, 10)).toBe(false);
    expect(nearRewardJustReached("stamps", 0, 1, 2)).toBe(true);
  });

  it("points : il reste au plus 10 % de l'objectif", () => {
    expect(nearRewardJustReached("points", 80, 92, 100)).toBe(true);
    expect(nearRewardJustReached("points", 91, 95, 100)).toBe(false); // déjà proche
    expect(nearRewardJustReached("points", 50, 70, 100)).toBe(false);
  });
});

describe("variables des messages", () => {
  const ctx = { firstName: "Léa", merchant: "Café Atlas", reward: "Un café offert", type: "stamps" as const, balance: 9, goal: 10 };

  it("prénom, commerce, récompense, solde, reste et objectif ; singulier et pluriel", () => {
    expect(fillMessage("{prenom}, plus que {reste} avant : {recompense} ({solde}) chez {commerce}. Objectif : {objectif}.", ctx)).toBe(
      "Léa, plus que 1 tampon avant : Un café offert (9 / 10) chez Café Atlas. Objectif : 10 tampons.",
    );
    expect(fillMessage("{reste}", { ...ctx, balance: 7 })).toBe("3 tampons");
    expect(fillMessage("{reste}", { ...ctx, balance: 12 })).toBe("0 tampon");
    expect(countLabel(1, "points")).toBe("1 point");
  });

  it("variables comprises dans toutes les langues, unités dans la langue du message", () => {
    expect(fillMessage("{firstname}, {remaining} ({progress})", { ...ctx, balance: 7 }, unitsIn("en"))).toBe("Léa, 3 stamps (7 / 10)");
    expect(fillMessage("{vorname}: noch {rest} bis {belohnung}", ctx, unitsIn("de"))).toBe("Léa: noch 1 Stempel bis Un café offert");
    expect(localizeTokens("{firstname}, {remaining} {unknown}", "it")).toBe("{nome}, {mancanti} {unknown}");
    expect(messageTokens("nl").map((t) => t.token)).toContain("{voornaam}");
  });

  it("anciennes variables {balance} et {goal} toujours comprises ; inconnues laissées telles quelles", () => {
    expect(fillMessage("({balance} / {goal}) {inconnu} {constructor} {toString}", ctx)).toBe("(9 / 10) {inconnu} {constructor} {toString}");
  });

  it("remplissage en deux temps : seules les valeurs connues sont remplacées", () => {
    const partial = fillMessage("Revenez chez {commerce} ({solde})", { merchant: "Café Atlas" });
    expect(partial).toBe("Revenez chez Café Atlas ({solde})");
    expect(fillMessage(partial, ctx)).toBe("Revenez chez Café Atlas (9 / 10)");
  });

  it("textes par défaut : mêmes phrases qu'avant les réglages", () => {
    expect(fillMessage(DEFAULT_AUTOMATIONS.welcome.body, { ...ctx, balance: 1 })).toBe("Votre carte de fidélité est prête : Un café offert au bout de 10 tampons.");
    expect(fillMessage(DEFAULT_AUTOMATIONS.winback.body, { ...ctx, balance: 4 })).toBe("Revenez chez Café Atlas : votre carte vous attend (4 / 10).");
  });
});

describe("réglages des automatisations", () => {
  it("valeurs par défaut, réglage illisible remplacé, réglage valide gardé", () => {
    expect(parseAutomations(null)).toEqual(DEFAULT_AUTOMATIONS);
    const parsed = parseAutomations({
      welcome: { enabled: false, header: "Salut", body: "Bienvenue {prenom}" },
      winback: { enabled: true, header: "Ok", body: "x", days: 12 },
      reward: "cassé",
    });
    expect(parsed.welcome).toEqual({ enabled: false, header: "Salut", body: "Bienvenue {prenom}" });
    expect(parsed.winback).toEqual(DEFAULT_AUTOMATIONS.winback);
    expect(parsed.reward).toEqual(DEFAULT_AUTOMATIONS.reward);
  });

  it("texte proposé : dans la langue de lecture, même coupé ; texte réécrit : tel quel", () => {
    const stored = mergeAutomations(null, { welcome: { ...DEFAULT_AUTOMATIONS.welcome, enabled: false }, reward: { enabled: true, header: "Bravo", body: "{recompense} !" } });
    expect(customizedKinds(stored)).toEqual(["reward"]);
    const english = parseAutomations(stored, "en");
    expect(english.welcome).toEqual({ ...defaultAutomations("en").welcome, enabled: false });
    expect(english.reward).toEqual({ enabled: true, header: "Bravo", body: "{recompense} !" });
    expect(english.birthday).toEqual(defaultAutomations("en").birthday);
    expect(defaultAutomations("de").welcome.header).toBe("Willkommen bei {geschaeft}");
  });
});

describe("offres", () => {
  it("sans abonnement : Pro ; offre choisie appliquée, essai compris ; inconnue : Essentiel", () => {
    expect(effectivePlan(null)).toBe("pro");
    expect(effectivePlan({ plan: "essential" })).toBe("essential");
    expect(effectivePlan({ plan: "pro" })).toBe("pro");
    expect(effectivePlan({ plan: "gold" })).toBe("essential");
  });

  it("Essentiel : tous les messages automatiques ; ni campagnes, groupes, alertes, QR du comptoir, parrainage ni chiffre d'affaires ; 3 employés", () => {
    expect(planHas("essential", "automations")).toBe(true);
    for (const feature of ["campaigns", "segments", "alerts", "counter_qr", "referral", "revenue", "gift_cards"] as const) {
      expect(planHas("essential", feature)).toBe(false);
      expect(planHas("pro", feature)).toBe(true);
    }
    expect(STAFF_LIMIT).toEqual({ essential: 3, pro: null });
    expect(PLAN_FEATURES.find((f) => f.id === "staff")).toMatchObject({ essential: STAFF_LIMIT.essential, pro: "unlimited" });
  });
});

describe("textes des alertes", () => {
  const base = { severity: "high" as const, at: "2026-10-13T10:00:00Z" };
  it("une phrase et un conseil pour chaque type, sans téléphone", () => {
    const alerts: DashboardAlert[] = [
      { ...base, kind: "card_volume", count: 7, customer: { id: "c", firstName: "Nora" } },
      { ...base, kind: "staff_volume", count: 40, average: 6, staff: { id: "s", name: "Karim" } },
      { ...base, kind: "voids", count: 4, staff: { id: "s", name: "Karim" } },
      { ...base, kind: "pin_locks", count: 2, device: { id: "d", label: "Caisse" } },
      { ...base, kind: "revoked_device", count: 1, device: { id: "d", label: null } },
      { ...base, kind: "high_amount", count: 1, amount: 1500, customer: { id: "c", firstName: "Nora" } },
      { ...base, kind: "otp_spike", count: 30, average: 2 },
    ];
    const t = translator("fr", "dashboard");
    const titles = alerts.map((a) => alertText(a, t).title);
    expect(titles).toEqual([
      "Carte de Nora : 7 opérations en 24 h",
      "Karim a donné 40 tampons en 7 jours",
      "Karim a annulé 4 opérations en 7 jours",
      "La tablette « Caisse » a été bloquée 2 fois (PIN faux)",
      "Une tablette, révoquée, essaie encore de se connecter",
      `Passage de ${(1500).toLocaleString("fr-FR")} € sur la carte de Nora`,
      "30 codes SMS envoyés en 24 h",
    ]);
    for (const a of alerts) expect(alertText(a, t).advice.length).toBeGreaterThan(10);
    expect(alertText(alerts[3]!, translator("en", "dashboard")).title).toBe("The tablet “Caisse” was locked 2 times (wrong PIN)");
  });
});

describe("contenu des offres affiché", () => {
  it("même découpage que le serveur : Pro ajoute exactement les fonctions Pro ; économies de l'annuel", async () => {
    const { PLANS, yearlySaving } = await import("@/lib/client/dashboard");
    expect(planHighlights("essential", fr).items).toContain(`Jusqu'à ${STAFF_LIMIT.essential} employés`);
    const pro = planHighlights("pro", fr).items.join(" ");
    for (const word of ["Campagnes", "Parrainage", "Groupes de clients", "Chiffre d'affaires", "Alertes", "Employés illimités"]) expect(pro).toContain(word);
    expect(planHighlights("essential", fr).items.join(" ")).toContain("anniversaire");
    expect(PLANS.map(yearlySaving)).toEqual([60, 120]);
  });
});

describe("services de la plateforme", () => {
  it("même liste côté serveur et tableau de bord ; seule la présence des variables compte", async () => {
    const { vi } = await import("vitest");
    const server = await import("@/lib/system/integrations");
    const client = await import("@/lib/client/dashboard");
    expect(client.INTEGRATIONS).toEqual([...server.INTEGRATIONS]);
    vi.stubEnv("INNGEST_EVENT_KEY", "");
    vi.stubEnv("INNGEST_SIGNING_KEY", "");
    vi.stubEnv("INNGEST_DEV", "");
    vi.stubEnv("EMAIL_PROVIDER_API_KEY", "");
    expect(server.integrationStatus()).toMatchObject({ scheduler: false, email: false });
    vi.stubEnv("INNGEST_EVENT_KEY", "x");
    vi.stubEnv("INNGEST_SIGNING_KEY", "y");
    vi.stubEnv("EMAIL_PROVIDER_API_KEY", "z");
    expect(server.integrationStatus()).toMatchObject({ scheduler: true, email: true });
    // Google Wallet : branché seulement une fois l'accès en publication accordé par Google.
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "3388000000012345678");
    vi.stubEnv("GOOGLE_SA_EMAIL", "wallet@test.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_SA_PRIVATE_KEY", "clé-de-test");
    vi.stubEnv("GOOGLE_WALLET_PUBLISHED", "");
    expect(server.integrationStatus()).toMatchObject({ google_wallet: false });
    vi.stubEnv("GOOGLE_WALLET_PUBLISHED", "1");
    expect(server.integrationStatus()).toMatchObject({ google_wallet: true });
    vi.unstubAllEnvs();
  });
});
