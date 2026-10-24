// Cartes cadeaux : code lisible, lecture du QR ou de l'adresse, montants saisis en euros.
import { describe, expect, it } from "vitest";
import { formatCents, parseEuros } from "@/lib/client/gift-cards";
import { generateGiftCode } from "@/lib/loyalty/gift-cards";
import { formatGiftCode, giftLastValidDay, isGiftCode, normalizeGiftCode, parseGiftScan } from "@/lib/loyalty/gift-code";

describe("code d'une carte cadeau", () => {
  it("10 caractères tirés parmi 31, sans 0, O, 1, I ni L", () => {
    const codes = Array.from({ length: 200 }, generateGiftCode);
    for (const code of codes) {
      expect(isGiftCode(code)).toBe(true);
      expect(code).not.toMatch(/[01ILO]/);
    }
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("saisie tolérante et affichage en deux groupes", () => {
    expect(normalizeGiftCode(" abcde-fghjk ")).toBe("ABCDEFGHJK");
    expect(isGiftCode("ABCDEFGHJ")).toBe(false);
    expect(isGiftCode("ABCDEFGHJ0")).toBe(false);
    expect(formatGiftCode("ABCDEFGHJK")).toBe("ABCDE-FGHJK");
  });

  it("QR « fg: » ou adresse de la page ; une carte de fidélité n'en est pas une", () => {
    expect(parseGiftScan("fg:ABCDEFGHJK")).toBe("ABCDEFGHJK");
    expect(parseGiftScan("https://fidelipass.fr/g/barbier-demo/ABCDEFGHJK")).toBe("ABCDEFGHJK");
    expect(parseGiftScan("https://fidelipass.fr/en/g/barbier-demo/ABCDE-FGHJK")).toBe("ABCDEFGHJK");
    expect(parseGiftScan("fp:AAAAAAAAAAAAAAAAAAAAAA")).toBeNull();
    expect(parseGiftScan("fg:ABC")).toBeNull();
    expect(parseGiftScan("https://exemple.fr/c/ABCDEFGHJK")).toBeNull();
  });

  it("dernier jour de validité : la veille du jour d'expiration", () => {
    expect(giftLastValidDay("2027-10-24T22:00:00Z").toISOString()).toBe("2027-10-24T21:59:59.000Z");
  });
});

describe("montants", () => {
  it("euros saisis → centimes entiers", () => {
    expect(parseEuros("12,5")).toBe(1250);
    expect(parseEuros("12.50 €")).toBe(1250);
    expect(parseEuros("40")).toBe(4000);
    expect(parseEuros("0,10")).toBe(10);
    expect(parseEuros("12,345")).toBeNull();
    expect(parseEuros("abc")).toBeNull();
    expect(parseEuros("")).toBeNull();
  });

  it("affichage en euros, sans centimes pour un montant rond si demandé", () => {
    expect(formatCents("fr", 2550)).toMatch(/^25,50\s€$/);
    expect(formatCents("fr", 2000, { compact: true })).toMatch(/^20\s€$/);
    expect(formatCents("en", 2000)).toBe("€20.00");
  });
});
