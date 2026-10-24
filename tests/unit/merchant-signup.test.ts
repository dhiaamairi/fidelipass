// Création du compte commerçant côté navigateur : adresse de la page, types de commerce (modèle de
// carte et textes dans chaque langue) et bouton « Ouvrir ma messagerie » après l'envoi du code.
import { describe, expect, it } from "vitest";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { mailAppFor } from "@/lib/client/mail-apps";
import { BUSINESS_KINDS, kindDesign } from "@/lib/dashboard/business-kinds";
import { translator } from "@/lib/i18n/catalog";
import { LOCALES } from "@/lib/i18n/config";
import { SLUG_PATTERN, slugify } from "@/lib/slug";

describe("adresse de la page", () => {
  it("tirée du nom : accents, espaces et signes retirés, 48 caractères au plus", () => {
    expect(slugify("Café Atlas")).toBe("cafe-atlas");
    expect(slugify("  L'Œil du Barbier !! ")).toBe("l-il-du-barbier");
    expect(slugify("Crêperie Bretonne & Cie")).toBe("creperie-bretonne-cie");
    expect(slugify("a".repeat(60))).toHaveLength(48);
    expect(slugify("é")).toBe("e");
    expect(SLUG_PATTERN.test(slugify("é"))).toBe(false);
  });
});

describe("types de commerce", () => {
  it("chaque type a un modèle de carte existant (sauf « autre ») et un objectif valable", () => {
    for (const kind of BUSINESS_KINDS) {
      expect(kind.goal, kind.id).toBeGreaterThanOrEqual(2);
      expect(kind.goal, kind.id).toBeLessThanOrEqual(50);
      if (kind.template) expect(CARD_TEMPLATES.map((t) => t.id), kind.id).toContain(kind.template);
    }
    expect(kindDesign("cafe")?.template).toBe("cafe");
    expect(kindDesign("generic")).toBeNull();
    expect(kindDesign(undefined)).toBeNull();
  });

  it.each(LOCALES)("%s : nom de chaque type et récompense proposée (sauf « autre »)", (locale) => {
    const t = translator(locale, "dashboard");
    for (const kind of BUSINESS_KINDS) {
      expect(t.dynamic(`create.kinds.${kind.id}.label`), kind.id).toBeTruthy();
      const reward = t.dynamic(`create.kinds.${kind.id}.reward`);
      if (kind.id === "generic") expect(reward).toBeUndefined();
      else {
        // Le serveur refuse une récompense de moins de 2 ou plus de 60 caractères.
        expect(reward?.length ?? 0, kind.id).toBeGreaterThanOrEqual(2);
        expect(reward?.length ?? 0, kind.id).toBeLessThanOrEqual(60);
      }
    }
  });
});

describe("messagerie de l'adresse", () => {
  it("grandes messageries reconnues, sans tenir compte des majuscules ; autres adresses sans bouton", () => {
    expect(mailAppFor("patron@gmail.com")?.name).toBe("Gmail");
    expect(mailAppFor(" Patron@Hotmail.FR ")?.name).toBe("Outlook");
    expect(mailAppFor("patron@orange.fr")?.url).toBe("https://messagerie.orange.fr/");
    expect(mailAppFor("patron@mon-salon.fr")).toBeNull();
    expect(mailAppFor("pas-une-adresse")).toBeNull();
  });
});
