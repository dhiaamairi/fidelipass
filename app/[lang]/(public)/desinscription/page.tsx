import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { Unsubscribe } from "./unsubscribe";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("public");
  return { title: t("unsubscribe.title"), robots: { index: false } };
}

// « Ne plus recevoir d'e-mails » : lien en bas de chaque e-mail envoyé aux clients (jeton après le #).
export default function UnsubscribePage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
      <Unsubscribe />
    </main>
  );
}
