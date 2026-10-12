// Contrôles pendant la saisie : mêmes règles que les schémas du serveur.
import { describe, expect, it } from "vitest";
import { emailError, firstNameError, phoneError, pinError, rangeError } from "@/lib/client/validation";

describe("firstNameError", () => {
  it("accepte les prénoms composés et accentués", () => {
    expect(firstNameError("Jean-Éric")).toBeNull();
    expect(firstNameError("N'Golo")).toBeNull();
    expect(firstNameError("  Zoé ")).toBeNull();
  });
  it("refuse vide, chiffres et trop long", () => {
    expect(firstNameError(" ")).toBe("Prénom obligatoire");
    expect(firstNameError("R2D2")).toBe("Lettres, espaces, apostrophes et tirets seulement");
    expect(firstNameError("a".repeat(51))).toBe("50 caractères maximum");
  });
});

describe("phoneError", () => {
  it("accepte les formats usuels", () => {
    expect(phoneError("06 12 34 56 78")).toBeNull();
    expect(phoneError("+33 6 12 34 56 78")).toBeNull();
    expect(phoneError("06.12.34.56.78")).toBeNull();
  });
  it("signale ce qui manque", () => {
    expect(phoneError("")).toBe("Numéro obligatoire");
    expect(phoneError("06 12 34")).toBe("Numéro incomplet");
    expect(phoneError("06 12 ab 56 78")).toBe("Chiffres uniquement");
    expect(phoneError("1".repeat(16))).toBe("Numéro trop long");
  });
});

describe("emailError, pinError, rangeError", () => {
  it("email", () => {
    expect(emailError("patron@exemple.fr")).toBeNull();
    expect(emailError("patron@exemple")).toBe("Adresse email incomplète");
    expect(emailError("")).toBe("Adresse obligatoire");
  });
  it("PIN à 4 chiffres", () => {
    expect(pinError("1234")).toBeNull();
    expect(pinError("123")).toBe("4 chiffres");
    expect(pinError("12a4")).toBe("4 chiffres");
  });
  it("entier dans un intervalle", () => {
    expect(rangeError(10, 2, 1000)).toBeNull();
    expect(rangeError(1, 2, 1000)).toBe("Entre 2 et 1000");
    expect(rangeError(2.5, 2, 1000)).toBe("Entre 2 et 1000");
  });
});
