// Calculs d'affichage côté navigateur : carte, délais, messages d'erreur.
import { describe, expect, it } from "vitest";
import { ApiClientError, errorText, formatDelay } from "@/lib/client/api";
import { cardColors, detectPlatform, progressPercent, remainingLabel, stampSlots, walletOrder } from "@/lib/client/card";

describe("cardColors", () => {
  it("garde les couleurs valides du commerce", () => {
    expect(cardColors({ bg: "#112233", fg: "#ffffff", label: "#AABBCC" })).toEqual({ bg: "#112233", fg: "#ffffff", label: "#AABBCC" });
  });

  it("revient aux couleurs FidéliPass si le design est absent ou invalide", () => {
    expect(cardColors(null)).toEqual({ bg: "#1F3A5F", fg: "#FFFFFF", label: "#C8D6E5" });
    expect(cardColors({ bg: "red", fg: "#fff", label: "url(x)" })).toEqual({ bg: "#1F3A5F", fg: "#FFFFFF", label: "#C8D6E5" });
  });
});

describe("stampSlots", () => {
  it("remplit autant de cases que de tampons", () => {
    expect(stampSlots(3, 5)?.map((s) => s.filled)).toEqual([true, true, true, false, false]);
  });

  it("borne un solde négatif (après annulation) ou supérieur à l'objectif", () => {
    expect(stampSlots(-2, 3)?.every((s) => !s.filled)).toBe(true);
    expect(stampSlots(12, 10)?.every((s) => s.filled)).toBe(true);
  });

  it("passe à la barre de progression au-delà de 20 cases", () => {
    expect(stampSlots(5, 20)).toHaveLength(20);
    expect(stampSlots(5, 100)).toBeNull();
  });
});

describe("progressPercent", () => {
  it("arrondit et borne entre 0 et 100", () => {
    expect(progressPercent(1, 3)).toBe(33);
    expect(progressPercent(-5, 100)).toBe(0);
    expect(progressPercent(150, 100)).toBe(100);
    expect(progressPercent(5, 0)).toBe(0);
  });
});

describe("remainingLabel", () => {
  const base = { goal: 10, type: "stamps" as const, rewardLabel: "Une coupe offerte" };

  it("accorde l'unité au singulier et au pluriel", () => {
    expect(remainingLabel({ ...base, balance: 9 })).toBe("Plus que 1 tampon avant : Une coupe offerte");
    expect(remainingLabel({ ...base, balance: 4 })).toBe("Plus que 6 tampons avant : Une coupe offerte");
    expect(remainingLabel({ ...base, type: "points", goal: 100, balance: 99 })).toBe("Plus que 1 point avant : Une coupe offerte");
  });

  it("compte depuis zéro quand le solde est négatif", () => {
    expect(remainingLabel({ ...base, balance: -1 })).toBe("Plus que 10 tampons avant : Une coupe offerte");
  });

  it("annonce la récompense quand l'objectif est atteint", () => {
    expect(remainingLabel({ ...base, balance: 10 })).toBe("Une coupe offerte : c'est le moment d'en profiter !");
  });
});

describe("detectPlatform", () => {
  it("reconnaît iPhone, iPad (mode bureau) et Android", () => {
    expect(detectPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148")).toBe("ios");
    expect(detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Mobile/15E148")).toBe("ios");
    expect(detectPlatform("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/130.0 Mobile")).toBe("android");
    expect(detectPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0")).toBe("other");
  });
});

describe("formatDelay", () => {
  it("affiche secondes, minutes puis heures", () => {
    expect(formatDelay(45)).toBe("45 s");
    expect(formatDelay(61)).toBe("2 min");
    expect(formatDelay(3600)).toBe("1 h");
    expect(formatDelay(5400)).toBe("1 h 30");
    expect(formatDelay(3900)).toBe("1 h 05");
  });
});

describe("errorText", () => {
  it("ajoute le délai d'attente quand l'API en donne un", () => {
    const error = new ApiClientError(429, "COOLDOWN_ACTIVE", "Tampon déjà ajouté récemment", { retryAfter: 5400 });
    expect(errorText(error)).toBe("Tampon déjà ajouté récemment (réessayez dans 1 h 30).");
  });

  it("reste générique pour une erreur inconnue", () => {
    expect(errorText(new Error("boom"))).toBe("Erreur inattendue, réessayez.");
  });

  it("retrouve le message d'un champ précis", () => {
    const error = new ApiClientError(400, "VALIDATION_ERROR", "Données invalides", { fields: [{ path: "phone", message: "Numéro invalide" }] });
    expect(error.fieldMessage("phone")).toBe("Numéro invalide");
    expect(error.fieldMessage("firstName")).toBeUndefined();
  });
});

describe("walletOrder", () => {
  const both = { apple: true, google: true };
  it("propose d'abord le Wallet du téléphone", () => {
    expect(walletOrder("ios", both)).toEqual(["apple", "google"]);
    expect(walletOrder("android", both)).toEqual(["google", "apple"]);
    expect(walletOrder("other", both)).toEqual(["apple", "google"]);
  });

  it("omet un Wallet non configuré", () => {
    expect(walletOrder("android", { apple: true, google: false })).toEqual(["apple"]);
    expect(walletOrder("ios", { apple: false, google: false })).toEqual([]);
  });
});
