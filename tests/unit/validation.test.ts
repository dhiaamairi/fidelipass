// Contrôles pendant la saisie : mêmes règles que les schémas du serveur.
import { describe, expect, it } from "vitest";
import { emailError, firstNameError, phoneError, pinError, rangeError } from "@/lib/client/validation";
import { translator } from "@/lib/i18n/catalog";

const t = translator("fr", "common");

describe("firstNameError", () => {
  it("accepte les prénoms composés et accentués", () => {
    expect(firstNameError("Jean-Éric", t)).toBeNull();
    expect(firstNameError("N'Golo", t)).toBeNull();
    expect(firstNameError("  Zoé ", t)).toBeNull();
  });
  it("refuse vide, chiffres et trop long", () => {
    expect(firstNameError(" ", t)).toBe("Prénom obligatoire");
    expect(firstNameError("R2D2", t)).toBe("Lettres, espaces, apostrophes et tirets seulement");
    expect(firstNameError("a".repeat(51), t)).toBe("50 caractères maximum");
  });
});

describe("phoneError", () => {
  it("accepte les formats usuels", () => {
    expect(phoneError("06 12 34 56 78", t)).toBeNull();
    expect(phoneError("+33 6 12 34 56 78", t)).toBeNull();
    expect(phoneError("06.12.34.56.78", t)).toBeNull();
  });
  it("signale ce qui manque", () => {
    expect(phoneError("", t)).toBe("Numéro obligatoire");
    expect(phoneError("06 12 34", t)).toBe("Numéro incomplet");
    expect(phoneError("06 12 ab 56 78", t)).toBe("Chiffres uniquement");
    expect(phoneError("1".repeat(16), t)).toBe("Numéro trop long");
  });
});

describe("emailError, pinError, rangeError", () => {
  it("email", () => {
    expect(emailError("patron@exemple.fr", t)).toBeNull();
    expect(emailError("patron@exemple", t)).toBe("Adresse email incomplète");
    expect(emailError("", t)).toBe("Adresse obligatoire");
  });
  it("PIN à 4 chiffres", () => {
    expect(pinError("1234", t)).toBeNull();
    expect(pinError("123", t)).toBe("4 chiffres");
    expect(pinError("12a4", t)).toBe("4 chiffres");
  });
  it("entier dans un intervalle", () => {
    expect(rangeError(10, 2, 1000, t)).toBeNull();
    expect(rangeError(1, 2, 1000, t)).toMatch(/^Entre 2 et 1\s000$/u); // nombres au format de la langue
    expect(rangeError(2.5, 2, 1000, t)).toMatch(/^Entre 2 et 1\s000$/u);
    expect(rangeError(1, 2, 50, translator("it", "common"))).toBe("Tra 2 e 50");
    expect(pinError("123", translator("de", "common"))).toBe("4 Ziffern");
  });
});
