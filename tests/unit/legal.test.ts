// Pages légales (mentions légales, conditions, confidentialité, sous-traitance) : chaque document
// a des sections complètes dans chaque langue, n'utilise que les variables fournies par la page,
// et l'identité de l'éditeur a un libellé pour chaque champ.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import { LOCALES } from "@/lib/i18n/config";
import { LEGAL_FIELDS, TERMS_VERSION } from "@/lib/legal/entity";

type Json = { [key: string]: Json | string };
const read = (locale: string) => JSON.parse(readFileSync(join(process.cwd(), "messages", locale, "legal.json"), "utf8")) as Json;
const ALLOWED_VARS = new Set(["company", "email", "address"]);

describe("documents légaux", () => {
  it.each(LOCALES)("%s : sections numérotées sans trou, chacune avec un titre et du texte", (locale) => {
    const messages = read(locale);
    for (const doc of Object.keys(LEGAL_DOCS)) {
      const document = messages[doc] as Json;
      const sections = Object.keys(document).filter((key) => /^s\d+$/.test(key));
      expect(sections.length, `${locale}/${doc}`).toBeGreaterThan(0);
      expect(sections.map((key) => Number(key.slice(1))).sort((a, b) => a - b)).toEqual(sections.map((_, i) => i + 1));
      for (const key of sections) {
        const section = document[key] as Record<string, string>;
        const parts = Object.keys(section).filter((part) => part !== "title");
        expect(section.title, `${locale}/${doc}.${key}`).toBeTruthy();
        expect(parts.length, `${locale}/${doc}.${key}`).toBeGreaterThan(0);
        for (const prefix of ["p", "l"]) {
          const numbers = parts.filter((part) => part.startsWith(prefix)).map((part) => Number(part.slice(1)));
          expect(numbers.sort((a, b) => a - b), `${locale}/${doc}.${key}.${prefix}`).toEqual(numbers.map((_, i) => i + 1));
        }
        expect(parts.every((part) => /^[pl]\d+$/.test(part)), `${locale}/${doc}.${key}`).toBe(true);
        for (const text of Object.values(section)) {
          for (const match of text.matchAll(/\{(\w+)\}/g)) expect(ALLOWED_VARS.has(match[1] ?? ""), `${locale}/${doc}.${key} : {${match[1]}}`).toBe(true);
        }
      }
    }
  });

  it("chaque champ de l'identité de l'éditeur a un libellé, et la version des conditions est une date", () => {
    const fields = (read("fr").notice as Json).fields as Json;
    expect(Object.keys(fields).sort()).toEqual([...LEGAL_FIELDS].sort());
    expect(TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
