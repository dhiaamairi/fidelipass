import type { Metadata } from "next";
import { pickMessages, translator } from "@/lib/i18n/catalog";
import { I18nProvider } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator(await getLocale(), "dashboard");
  return {
    title: { default: t("meta.title"), template: "%s · FidéliPass" },
    robots: { index: false },
  };
}

export default async function DashboardRootLayout({ children }: LayoutProps<"/[lang]/dashboard">) {
  const locale = await getLocale();
  return (
    <I18nProvider locale={locale} messages={pickMessages(locale, ["dashboard"])}>
      <div className="flex min-h-dvh flex-1 flex-col bg-canvas">{children}</div>
    </I18nProvider>
  );
}
