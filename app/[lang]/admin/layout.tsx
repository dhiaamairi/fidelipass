import type { Metadata } from "next";
import { pickMessages, translator } from "@/lib/i18n/catalog";
import { I18nProvider } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";

// Espace administrateur de la plateforme : jamais indexé ; l'accès est vérifié par chaque appel
// d'API (adminHandler, adresse dans ADMIN_EMAILS), la page elle-même ne contient aucune donnée.
export async function generateMetadata(): Promise<Metadata> {
  const t = translator(await getLocale(), "admin");
  return { title: { default: t("meta"), template: "%s · FidéliPass" }, robots: { index: false, follow: false } };
}

export default async function AdminLayout({ children }: LayoutProps<"/[lang]/admin">) {
  const locale = await getLocale();
  return (
    <I18nProvider locale={locale} messages={pickMessages(locale, ["admin", "dashboard"])}>
      <div className="flex min-h-dvh flex-1 flex-col bg-canvas">{children}</div>
    </I18nProvider>
  );
}
