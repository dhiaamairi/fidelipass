// Calculs d'affichage côté navigateur : carte, délais, messages d'erreur.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buttonClass } from "@/components/ui";
import { ApiClientError, errorText, formatDelay } from "@/lib/client/api";
import {
  detectPlatform,
  progressPercent,
  remainingLabel,
  stampSlots,
  WALLET_BADGE_HEIGHT,
  WALLET_BADGE_VIEWBOX,
  walletBadge,
  walletOrder,
  type WalletKind,
} from "@/lib/client/card";
import { translator } from "@/lib/i18n/catalog";
import { LOCALES, type Locale } from "@/lib/i18n/config";

const common = translator("fr", "common");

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
    expect(remainingLabel({ ...base, balance: 9 }, common)).toBe("Plus que 1 tampon avant : Une coupe offerte");
    expect(remainingLabel({ ...base, balance: 4 }, common)).toBe("Plus que 6 tampons avant : Une coupe offerte");
    expect(remainingLabel({ ...base, type: "points", goal: 100, balance: 99 }, common)).toBe("Plus que 1 point avant : Une coupe offerte");
    expect(remainingLabel({ ...base, balance: 9 }, translator("en", "common"))).toBe("Only 1 stamp to go before: Une coupe offerte");
    expect(remainingLabel({ ...base, balance: 4 }, translator("de", "common"))).toBe("Nur noch 6 Stempel bis: Une coupe offerte");
  });

  it("compte depuis zéro quand le solde est négatif", () => {
    expect(remainingLabel({ ...base, balance: -1 }, common)).toBe("Plus que 10 tampons avant : Une coupe offerte");
  });

  it("annonce la récompense quand l'objectif est atteint", () => {
    expect(remainingLabel({ ...base, balance: 10 }, common)).toBe("Une coupe offerte : c'est le moment d'en profiter !");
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

describe("walletBadge", () => {
  const BADGES = join(process.cwd(), "public", "wallet", "badges");
  const KINDS: WalletKind[] = ["apple", "google"];
  // Empreintes des fichiers tels que livrés par Apple (Add-to-Apple-Wallet.zip) et Google
  // (add-to-wallet-svg.zip, version condensée « add-wallet-badge ») : un badge ne se modifie pas.
  const OFFICIAL: Record<Locale, Record<WalletKind, string>> = {
    fr: {
      apple: "a3012ff265f1b55d9fee01818439505eb4294f29bc0f412fea69a9882f45e065", // FR_Add_to_Apple_Wallet_RGB_102921.svg
      google: "3bd51e93e8412d714d816e2d62c208ab60920d81f5889ae7c072efcd9499dcf0", // frFR_add_to_google_wallet_add-wallet-badge.svg
    },
    en: {
      apple: "052b3b446860fd2f9b49c2f0336038947623a5a9433ee3583585b8552ff6f506", // US-UK_Add_to_Apple_Wallet_RGB_101421.svg
      google: "1d6e1e9c6da8e8b20abd49607d80d339aec46594ee03bf85f3115460fb22abb3", // enGB_add_to_google_wallet_add-wallet-badge.svg
    },
    it: {
      apple: "c1ab77ab71bae695c478ad47a12b25cc1de9831731cb1ab1bfa47d2e70d27805", // IT_Add_to_Apple_Wallet_RGB_101821.svg
      google: "4b7548890dbd88f4b7b8c2722df6730b821f5e334016e692d445b5bcb47243d1", // it_add_to_google_wallet_add-wallet-badge.svg
    },
    de: {
      apple: "cbb0a4cd86a5785b78057d5a82975d67eac15253fb705a829a85b1d512ddce52", // DE_Add_to_Apple_Wallet_RGB_101421.svg
      google: "8ad2913864b48714d490e590dc5870c7252babf91213183c8890795b0b0698b8", // de_add_to_google_wallet_add-wallet-badge.svg
    },
    nl: {
      apple: "ff2d79f592600ae7c9553e0f18f1f5a9e5fb82bdc6f301a428fde6462438d2ad", // NL_Add_to_Apple_Wallet_RGB_101921.svg
      google: "b63ccccd5bf7818829e01e79c25be070e8476ce4d6fddec4899b8bfcb0992745", // nl_add_to_google_wallet_add-wallet-badge.svg
    },
  };

  it("un dossier par langue du site, avec les deux badges et rien d'autre", () => {
    expect(readdirSync(BADGES).sort()).toEqual([...LOCALES].sort());
    for (const locale of LOCALES) expect(readdirSync(join(BADGES, locale)).sort(), locale).toEqual(["apple.svg", "google.svg"]);
  });

  it.each(LOCALES)("%s : badges officiels non modifiés, servis depuis le dossier de la langue", (locale) => {
    for (const kind of KINDS) {
      const file = readFileSync(join(BADGES, locale, `${kind}.svg`));
      expect(createHash("sha256").update(file).digest("hex"), `${locale}/${kind}`).toBe(OFFICIAL[locale][kind]);
      const viewBox = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(file.toString("utf8"));
      expect(viewBox?.slice(1).map(Number), `${locale}/${kind}`).toEqual([...WALLET_BADGE_VIEWBOX[locale][kind]]);
      expect(walletBadge(locale, kind).src).toBe(`/wallet/badges/${locale}/${kind}.svg`);
    }
  });

  it("respecte les tailles des chartes et tient sur un téléphone", () => {
    // Google : 48 dp minimum, et au moins aussi haut que les autres boutons de la page (h-14).
    expect(WALLET_BADGE_HEIGHT).toBeGreaterThanOrEqual(48);
    expect(buttonClass("primary", "lg")).toContain("h-14");
    expect(WALLET_BADGE_HEIGHT).toBe(56);
    for (const locale of LOCALES) {
      for (const kind of KINDS) {
        const { width, height } = walletBadge(locale, kind);
        const [vw, vh] = WALLET_BADGE_VIEWBOX[locale][kind];
        expect(height).toBe(WALLET_BADGE_HEIGHT);
        expect(Math.abs(width / height - vw / vh), `${locale}/${kind} : proportions`).toBeLessThan(0.01);
        expect(width, `${locale}/${kind} : écran de 375 px moins 2 × 16 px`).toBeLessThanOrEqual(343);
      }
    }
  });

  it.each(LOCALES)("%s : texte alternatif traduit pour chaque badge", (locale) => {
    const t = translator(locale, "public");
    expect(t("card.addApple")).toMatch(/Apple/);
    expect(t("card.addGoogle")).toMatch(/Google Wallet/);
  });
});
