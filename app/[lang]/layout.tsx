import type { Metadata, Viewport } from "next";
import "../globals.css";
import { pickMessages, translator } from "@/lib/i18n/catalog";
import { I18nProvider } from "@/lib/i18n/client";
import { LOCALES } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";

// Une version de chaque page par langue. La langue vient de l'adresse réécrite par proxy.ts
// (cookie de préférence, sinon langue du téléphone) : les adresses visibles ne changent pas.
export async function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = translator(await getLocale(), "common");
  return {
    title: { default: "FidéliPass", template: "%s · FidéliPass" },
    description: t("meta.description"),
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // plein écran sur iPhone : les marges sûres sont gérées en CSS
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

// Police du système (globals.css) : aucune police à télécharger.
export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await getLocale();
  return (
    <html lang={locale} className="h-full">
      <body className="flex min-h-full flex-col">
        <I18nProvider locale={locale} messages={pickMessages(locale, ["common"])}>
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
