"use client";

import "./globals.css";
import { useSyncExternalStore } from "react";
import { ExclamationTriangleIcon } from "@/components/icons";
import { Button, EmptyState } from "@/components/ui";
import { DEFAULT_LOCALE, LOCALE_COOKIE, resolveLocale, type Locale } from "@/lib/i18n/config";
import de from "@/messages/de/fallback.json";
import en from "@/messages/en/fallback.json";
import fr from "@/messages/fr/fallback.json";
import it from "@/messages/it/fallback.json";
import nl from "@/messages/nl/fallback.json";

const TEXTS: Record<Locale, typeof fr> = { fr, en, it, de, nl };
const noSubscribe = () => () => {};

// Sans mise en page racine ni serveur : langue lue dans le navigateur (préférence, puis téléphone).
function browserLocale(): Locale {
  const cookie = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`))?.[1];
  return resolveLocale(cookie, navigator.languages.join(","));
}

// Erreur dans la mise en page racine : cette page remplace tout le document (html et body).
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const locale = useSyncExternalStore(noSubscribe, browserLocale, () => DEFAULT_LOCALE);
  const t = TEXTS[locale];
  return (
    <html lang={locale} className="h-full">
      <body className="flex min-h-full flex-col bg-canvas">
        <title>{`${t.title} · FidéliPass`}</title>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4">
          <EmptyState
            icon={<ExclamationTriangleIcon />}
            tone="danger"
            title={t.title}
            action={
              <Button size="lg" className="rounded-full px-7" onClick={retry}>
                {t.retry}
              </Button>
            }
          >
            {t.body}
            {error.digest ? (
              <>
                {" "}
                {t.reference} <span className="font-mono text-ink">{error.digest}</span>
              </>
            ) : null}
          </EmptyState>
        </main>
      </body>
    </html>
  );
}
