import type { Metadata, Viewport } from "next";
import { pickMessages, translator } from "@/lib/i18n/catalog";
import { I18nProvider } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const title = translator(await getLocale(), "counter")("meta.title");
  return {
    title,
    manifest: "/counter.webmanifest",
    // Barre d'état transparente : la caméra occupe tout l'écran une fois l'app installée.
    appleWebApp: { capable: true, title, statusBarStyle: "black-translucent" },
    robots: { index: false },
  };
}

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  // Tablette posée au comptoir : pas de zoom accidentel pendant le service.
  maximumScale: 1,
  userScalable: false,
};

// Le comptoir est toujours sombre (caméra plein écran, pavé façon écran de verrouillage).
export default async function CounterLayout({ children }: LayoutProps<"/[lang]/counter">) {
  const locale = await getLocale();
  return (
    <I18nProvider locale={locale} messages={pickMessages(locale, ["counter"])}>
      <div className="scheme-dark flex min-h-dvh flex-1 flex-col bg-canvas text-ink">{children}</div>
    </I18nProvider>
  );
}
