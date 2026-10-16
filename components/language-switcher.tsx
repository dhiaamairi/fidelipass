"use client";

import { useState } from "react";
import { GlobeIcon } from "./icons";
import { switchLocale, useLocale, useT } from "@/lib/i18n/client";
import { LOCALE_NAMES, LOCALES, isLocale, type Locale } from "@/lib/i18n/config";

// Choix de la langue (mémorisé un an dans le cookie fp_locale). `onSelect` : action avant le
// rechargement, par exemple enregistrer la langue du commerce pour ses emails.
export function LanguageSwitcher({ className = "", onSelect }: { className?: string; onSelect?: (locale: Locale) => Promise<void> }) {
  const locale = useLocale();
  const t = useT("common");
  const [busy, setBusy] = useState(false);

  async function change(value: string) {
    if (!isLocale(value) || value === locale) return;
    setBusy(true);
    try {
      await onSelect?.(value);
    } catch {
      // la préférence du navigateur suffit : l'enregistrement côté serveur sera refait au prochain choix
    }
    switchLocale(value);
  }

  return (
    <label className={`relative inline-flex items-center gap-1.5 text-sm text-muted ${className}`}>
      <GlobeIcon className="pointer-events-none size-4" />
      <span className="sr-only">{t("language.label")}</span>
      <select
        value={locale}
        disabled={busy}
        onChange={(event) => void change(event.target.value)}
        className="cursor-pointer appearance-none bg-transparent py-1 pr-1 text-sm text-muted outline-none hover:text-ink focus-visible:text-ink disabled:opacity-50"
      >
        {LOCALES.map((code) => (
          <option key={code} value={code} lang={code}>
            {LOCALE_NAMES[code]}
          </option>
        ))}
      </select>
    </label>
  );
}
