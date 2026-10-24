import { pickMessages } from "@/lib/i18n/catalog";
import { I18nProvider } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";

// Éditeur de carte : messages « editor » (interface et libellés de la bibliothèque) pour le navigateur.
export default async function ProgramLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <I18nProvider locale={locale} messages={pickMessages(locale, ["editor"])}>
      {children}
    </I18nProvider>
  );
}
