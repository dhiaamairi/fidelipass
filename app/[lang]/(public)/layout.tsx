import { pickMessages } from "@/lib/i18n/catalog";
import { I18nProvider } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";

// Pages du client final (inscription, carte web) : messages « public » transmis au navigateur.
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <I18nProvider locale={locale} messages={pickMessages(locale, ["public"])}>
      {children}
    </I18nProvider>
  );
}
