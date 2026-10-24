// Tableau de bord côté navigateur : statut d'abonnement, dates, différences à enregistrer.
import { describe, expect, it } from "vitest";
import {
  changedFields,
  daysSince,
  formatDate,
  formatDateTime,
  formatPhone,
  isReadOnly,
  overviewPeriod,
  lastVisitLabel,
  percent,
  PLANS,
  subscriptionLabel,
  trialDaysLeft,
} from "@/lib/client/dashboard";
import { translator } from "@/lib/i18n/catalog";

const common = translator("fr", "common");

const sub = (status: "trialing" | "active" | "past_due" | "paused" | "canceled") => ({
  plan: "essential" as const,
  interval: "month" as const,
  status,
  currentPeriodEnd: null,
  trialEnd: null,
});

describe("abonnement", () => {
  it("lecture seule en pause, résilié, ou essai terminé sans offre (SPEC §10)", () => {
    expect(isReadOnly(null)).toBe(false); // pas encore d'abonnement : écritures permises
    expect(isReadOnly(null, { endsAt: "2026-11-08T12:00:00Z", expired: false })).toBe(false);
    expect(isReadOnly(null, { endsAt: "2026-10-01T12:00:00Z", expired: true })).toBe(true);
    expect(isReadOnly(sub("trialing"))).toBe(false);
    expect(isReadOnly(sub("past_due"))).toBe(false);
    expect(isReadOnly(sub("paused"))).toBe(true);
    expect(isReadOnly(sub("canceled"))).toBe(true);
  });

  it("jours d'essai restants, arrondis au jour supérieur", () => {
    const now = Date.UTC(2026, 9, 24, 12);
    expect(trialDaysLeft({ endsAt: new Date(now + 15 * 86_400_000).toISOString(), expired: false }, now)).toBe(15);
    expect(trialDaysLeft({ endsAt: new Date(now + 3_600_000).toISOString(), expired: false }, now)).toBe(1);
    expect(trialDaysLeft({ endsAt: new Date(now - 3_600_000).toISOString(), expired: true }, now)).toBe(0);
  });

  it("libellé lisible", () => {
    expect(subscriptionLabel(null, common)).toBe("Pas encore d'abonnement");
    expect(subscriptionLabel(null, common, { endsAt: "2026-11-08T12:00:00Z", expired: false })).toBe("Essai gratuit · jusqu'au 8 nov. 2026");
    expect(subscriptionLabel(null, common, { endsAt: "2026-10-01T12:00:00Z", expired: true })).toBe("Essai gratuit terminé");
    expect(subscriptionLabel(sub("trialing"), common)).toBe("Essentiel · essai gratuit");
    expect(subscriptionLabel({ ...sub("past_due"), plan: "pro" }, common)).toBe("Pro · paiement en échec");
    expect(subscriptionLabel(sub("trialing"), translator("de", "common"))).toBe("Essenziell · kostenloser Test");
  });

  it("tarifs de la spec (HT)", () => {
    expect(PLANS).toEqual([
      { id: "essential", month: 29, year: 288 },
      { id: "pro", month: 49, year: 468 },
    ]);
  });
});

describe("dates en heure de Paris", () => {
  const now = Date.parse("2026-10-12T10:00:00Z");

  it("formate en français, fuseau Europe/Paris", () => {
    expect(formatDate("2026-10-11T23:30:00Z", "fr")).toBe("12 oct. 2026"); // déjà le 12 à Paris
    expect(formatDateTime("2026-10-11T16:05:00Z", "fr")).toBe("11/10/2026 18:05");
    expect(formatDate(null, "fr")).toBe("—");
    expect(formatDate("2026-10-11T23:30:00Z", "de")).toBe("12.10.2026");
    expect(formatDateTime("2026-10-11T16:05:00Z", "en")).toBe("11/10/2026, 18:05");
  });

  it("dernière visite relative", () => {
    expect(daysSince(null, now)).toBeNull();
    expect(lastVisitLabel(null, now, common)).toBe("Jamais venu");
    expect(lastVisitLabel("2026-10-12T08:00:00Z", now, common)).toBe("Aujourd'hui");
    expect(lastVisitLabel("2026-10-11T08:00:00Z", now, common)).toBe("Hier");
    expect(lastVisitLabel("2026-09-01T10:00:00Z", now, common)).toBe("Il y a 41 jours");
    expect(lastVisitLabel("2026-09-01T10:00:00Z", now, translator("en", "common"))).toBe("41 days ago");
  });

  it("pourcentage arrondi, ou tiret sans donnée", () => {
    expect(percent(0.4567, "fr")).toMatch(/^46\s%$/u); // espace fine insécable en français
    expect(percent(0.4567, "en")).toBe("46%");
    expect(percent(null, "fr")).toBe("—");
  });
});

describe("changedFields", () => {
  it("ne garde que ce qui change, objets comparés en entier", () => {
    const before = { name: "Carte", goal: 10, design: { bg: "#000000", fg: "#FFFFFF" } };
    expect(changedFields(before, { ...before })).toEqual({});
    expect(changedFields(before, { ...before, goal: 8 })).toEqual({ goal: 8 });
    // Le design part en entier : le serveur remplace l'objet au lieu de le fusionner.
    expect(changedFields(before, { ...before, design: { bg: "#111111", fg: "#FFFFFF" } })).toEqual({ design: { bg: "#111111", fg: "#FFFFFF" } });
  });
});

describe("formatPhone", () => {
  it("groupe un numéro français par deux chiffres", () => {
    expect(formatPhone("+33612345678")).toBe("+33 6 12 34 56 78");
  });
  it("laisse les autres pays au format E.164", () => {
    expect(formatPhone("+32470123456")).toBe("+32470123456");
    expect(formatPhone("+41791234567")).toBe("+41791234567");
  });
});

describe("overviewPeriod", () => {
  const now = Date.parse("2026-10-12T10:41:27.500Z");

  it("compte ce qui vient d'arriver : la période va jusqu'à la fin de la minute en cours", () => {
    const { from, to } = overviewPeriod(now, 7);
    expect(to.toISOString()).toBe("2026-10-12T10:42:00.000Z");
    expect(to.getTime()).toBeGreaterThan(now);
    expect(from.toISOString()).toBe("2026-10-05T10:42:00.000Z");
  });

  it("même adresse tout au long d'une minute, y compris pile sur la minute", () => {
    expect(overviewPeriod(Date.parse("2026-10-12T10:41:00.000Z"), 30).to.toISOString()).toBe("2026-10-12T10:42:00.000Z");
    expect(overviewPeriod(Date.parse("2026-10-12T10:41:59.999Z"), 30).to.toISOString()).toBe("2026-10-12T10:42:00.000Z");
  });
});
