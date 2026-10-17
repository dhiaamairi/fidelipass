// Langues de la plateforme : fichiers de traduction complets et cohérents, choix de la langue,
// traducteur, et messages réellement envoyés (SMS, emails, Wallet) dans chaque langue.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CARD_FONTS } from "@/lib/card-design/fonts";
import { ICON_CATEGORIES, STAMP_ICONS } from "@/lib/card-design/icons";
import { BANNER_LIBRARY, STAMP_ART } from "@/lib/card-design/library";
import { PALETTES } from "@/lib/card-design/palettes";
import { PATTERNS } from "@/lib/card-design/patterns";
import { findSpecialty, SECTORS } from "@/lib/card-design/sectors";
import { STAMP_SHAPES } from "@/lib/card-design/shapes";
import { CARD_TEMPLATES, TEMPLATE_GROUPS } from "@/lib/card-design/templates";
import { BRAND_STYLE_LABELS, proThemes } from "@/lib/card-design/themes";
import { translator } from "@/lib/i18n/catalog";
import { LOCALES, matchAcceptLanguage, resolveLocale, splitLocalePrefix } from "@/lib/i18n/config";
import { fill, formatNumber, splitRich } from "@/lib/i18n/format";
import { parseValidationKey, validationKey } from "@/lib/i18n/keys";
import { requestLocale } from "@/lib/i18n/request";
import { createTranslator } from "@/lib/i18n/translator";
import { NAMESPACES } from "@/lib/i18n/types";
import { renderEmail } from "@/lib/messaging/email";
import { renderMessage, renderSms, unitLabel } from "@/lib/messaging/templates";

const MESSAGES = join(process.cwd(), "messages");
const PLURAL_FORMS = new Set(["zero", "one", "two", "few", "many", "other"]);

type Json = { [key: string]: Json | string };

function read(locale: string, file: string): Json {
  return JSON.parse(readFileSync(join(MESSAGES, locale, file), "utf8")) as Json;
}

// Chemin « a.b.c » → texte, pour tous les textes d'un fichier (formes plurielles comprises).
function leaves(node: Json, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === "string") out.set(`${prefix}${key}`, value);
    else for (const [path, text] of leaves(value, `${prefix}${key}.`)) out.set(path, text);
  }
  return out;
}

const tokens = (text: string) => [...text.matchAll(/\{(\w+)\}|<\/?(\w+)>/g)].map((m) => m[0]).sort();
const files = readdirSync(join(MESSAGES, "fr")).sort();

describe("fichiers de traduction", () => {
  it("chaque langue a les mêmes fichiers que le français, et chaque fichier est un espace de noms déclaré", () => {
    expect(readdirSync(MESSAGES).sort()).toEqual([...LOCALES].sort());
    for (const locale of LOCALES) expect(readdirSync(join(MESSAGES, locale)).sort(), locale).toEqual(files);
    expect(files.map((f) => f.replace(/\.json$/, "")).sort()).toEqual([...NAMESPACES].sort());
  });

  it.each(LOCALES)("%s : mêmes clés que le français, aucun texte vide", (locale) => {
    for (const file of files) {
      const reference = leaves(read("fr", file));
      const translated = leaves(read(locale, file));
      expect([...translated.keys()].sort(), `${locale}/${file}`).toEqual([...reference.keys()].sort());
      for (const [path, text] of translated) {
        // Seuls les morceaux de titre placés avant ou après un mot mis en valeur peuvent être vides.
        if (/title(Before|After)$/.test(path)) continue;
        expect(text.trim(), `${locale}/${file} ${path}`).not.toBe("");
      }
    }
  });

  it.each(LOCALES)("%s : mêmes variables {…} et balises <…> que le français", (locale) => {
    for (const file of files) {
      const reference = leaves(read("fr", file));
      for (const [path, text] of leaves(read(locale, file))) {
        expect(tokens(text), `${locale}/${file} ${path}`).toEqual(tokens(reference.get(path) ?? ""));
      }
    }
  });

  it("un objet contenant « other » est toujours un jeu de formes plurielles", () => {
    const check = (node: Json, path: string) => {
      for (const [key, value] of Object.entries(node)) {
        if (typeof value === "string") continue;
        if ("other" in value) expect(Object.keys(value).every((k) => PLURAL_FORMS.has(k)), `${path}${key}`).toBe(true);
        check(value, `${path}${key}.`);
      }
    };
    for (const file of files) check(read("fr", file), `${file}:`);
  });
});

describe("choix de la langue", () => {
  it("Accept-Language : première langue prise en charge, par préférence", () => {
    expect(matchAcceptLanguage("nl-BE,nl;q=0.9,en;q=0.8")).toBe("nl");
    expect(matchAcceptLanguage("de-CH")).toBe("de");
    expect(matchAcceptLanguage("es-ES,es;q=0.9,it;q=0.5")).toBe("it");
    expect(matchAcceptLanguage("en;q=0.2,fr;q=0.8")).toBe("fr");
    expect(matchAcceptLanguage("ja,zh")).toBeNull();
    expect(matchAcceptLanguage(null)).toBeNull();
  });

  it("le cookie de préférence passe avant le navigateur, le français en dernier recours", () => {
    expect(resolveLocale("it", "de-DE")).toBe("it");
    expect(resolveLocale("xx", "de-DE")).toBe("de");
    expect(resolveLocale(null, "pt-BR")).toBe("fr");
    const request = new Request("http://localhost/api", { headers: { cookie: "a=1; fp_locale=nl", "accept-language": "en" } });
    expect(requestLocale(request)).toBe("nl");
    expect(requestLocale(new Request("http://localhost/api", { headers: { "accept-language": "en-GB" } }))).toBe("en");
  });

  it("adresse préfixée par une langue (/en/…) ; une adresse de commerce n'en est pas une", () => {
    expect(splitLocalePrefix("/en")).toEqual({ locale: "en", rest: "/" });
    expect(splitLocalePrefix("/de/dashboard/clients")).toEqual({ locale: "de", rest: "/dashboard/clients" });
    expect(splitLocalePrefix("/barbier-demo")).toBeNull();
    expect(splitLocalePrefix("/c/123")).toBeNull();
    expect(splitLocalePrefix("/es/x")).toBeNull();
  });
});

describe("traducteur", () => {
  const messages = { hello: "Bonjour {name}", stamps: { one: "{count} tampon", other: "{count} tampons" }, rich: "Voir <b>ici</b> !" };
  // Messages de test : forme libre, hors catalogue.
  const t = createTranslator("fr", "common", messages as never, { fallbackOnly: "Repli" } as never);

  it("variables, pluriels, repli et clé inconnue", () => {
    expect(t("hello" as never, { name: "Lina" })).toBe("Bonjour Lina");
    expect(t("stamps" as never, { count: 1 })).toBe("1 tampon");
    expect(t("stamps" as never, { count: 3 })).toBe("3 tampons");
    expect(t("fallbackOnly" as never)).toBe("Repli");
    expect(t.dynamic("absent")).toBeUndefined();
    expect(t("absent" as never)).toBe("common.absent");
  });

  it("nombres au format de la langue, balises découpées", () => {
    expect(fill("{n} €", { n: 1500 }, "de")).toBe("1.500 €");
    expect(fill("{n}", { n: 1500 }, "en")).toBe("1,500");
    expect(formatNumber("it", 0.5, { style: "percent" })).toBe("50%");
    expect(splitRich("Voir <b>ici</b> !")).toEqual([
      { tag: null, text: "Voir " },
      { tag: "b", text: "ici" },
      { tag: null, text: " !" },
    ]);
  });

  it("clés de validation avec variables", () => {
    expect(parseValidationKey(validationKey("phone"))).toEqual({ key: "phone" });
    expect(parseValidationKey(validationKey("imageTooHeavy", { max: 512 }))).toEqual({ key: "imageTooHeavy", vars: { max: 512 } });
    expect(parseValidationKey("Texte libre")).toBeNull();
  });
});

describe("messages envoyés dans la langue du client ou du commerce", () => {
  it("SMS, notifications Wallet et unités accordées", () => {
    expect(renderSms("otp", { merchant: "Barbier", code: "123456" }, "de")).toBe(
      "Barbier: Ihr Code lautet 123456. 10 Minuten gültig. Geben Sie ihn an niemanden weiter.",
    );
    expect(renderMessage("redeemHeader", {}, "nl")).toBe("Beloning gebruikt");
    expect(unitLabel("stamps", 1, "it")).toBe("timbro");
    expect(unitLabel("stamps", 8, "it")).toBe("timbri");
    expect(unitLabel("points", 8, "en")).toBe("points");
  });

  it("emails du patron", () => {
    const email = renderEmail("trial_will_end", { merchant: "Café Atlas", trialEnd: "12/11/2026" }, "en");
    expect(email.subject).toBe("Café Atlas: your FidéliPass trial ends on 12/11/2026");
    expect(email.text).not.toMatch(/\{\w+\}/);
  });

  it("chaque langue a un message pour chaque code d'erreur", () => {
    for (const locale of LOCALES) expect(translator(locale, "errors")("CARD_NOT_FOUND"), locale).not.toBe("errors.CARD_NOT_FOUND");
  });
});

describe("éditeur de carte : le fichier français reprend les libellés de référence", () => {
  const data = read("fr", "editor.json").data as Json;
  const section = (name: string) => data[name] as Json;

  it("icônes, illustrations, bibliothèque, formes, palettes, motifs", () => {
    for (const [id, icon] of Object.entries(STAMP_ICONS)) expect(section("icons")[id], id).toEqual({ label: icon.label, keywords: icon.keywords });
    for (const c of ICON_CATEGORIES) expect(section("iconCategories")[c.id]).toBe(c.label);
    for (const [id, art] of Object.entries(STAMP_ART)) expect(section("art")[id], id).toEqual({ label: art.label, keywords: art.keywords });
    for (const [id, photo] of Object.entries(BANNER_LIBRARY)) expect(section("library")[id], id).toBe(photo.label);
    for (const [id, shape] of Object.entries(STAMP_SHAPES)) expect(section("shapes")[id], id).toBe(shape.label);
    for (const palette of PALETTES) expect(section("palettes")[palette.id], palette.id).toBe(palette.name);
    for (const [id, pattern] of Object.entries(PATTERNS)) expect(section("patterns")[id], id).toBe(pattern.label);
    const fonts = read("fr", "editor.json").fonts as Json;
    for (const [id, font] of Object.entries(CARD_FONTS)) expect(fonts[id], id).toEqual(font);
  });

  it("modèles, métiers, styles et thèmes", () => {
    for (const group of TEMPLATE_GROUPS) expect(section("templateGroups")[group.id]).toBe(group.label);
    for (const template of CARD_TEMPLATES) expect(section("templates")[template.id], template.id).toEqual({ name: template.name, sector: template.sector });
    for (const sector of SECTORS) {
      const entry = section("sectors")[sector.id] as Json;
      expect(entry.label, sector.id).toBe(sector.label);
      for (const s of sector.specialties) expect((entry.specialties as Json)[s.id], s.id).toEqual({ label: s.label, keywords: s.keywords });
    }
    for (const [id, label] of Object.entries(BRAND_STYLE_LABELS)) expect(section("styles")[id]).toBe(label);
    const withPhoto = findSpecialty("pizzeria")?.specialty ?? null;
    for (const theme of proThemes({ specialty: withPhoto, color: "#336699", style: null })) expect(section("themes")[theme.id], theme.id).toBe(theme.name);
  });
});
