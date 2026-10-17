import type { Metadata } from "next";
import Link from "next/link";
import { SignpostIcon } from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { buttonClass, EmptyState } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("common");
  return { title: t("notFound.title") };
}

// Toute adresse inconnue (et tout notFound()) : on dit où l'on est et on propose une sortie.
export default async function NotFound() {
  const t = await getT("common");
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4">
        <EmptyState
          icon={<SignpostIcon />}
          title={t("notFound.title")}
          action={
            <Link href="/" className={`${buttonClass("primary", "lg")} rounded-full px-7`}>
              {t("notFound.home")}
            </Link>
          }
        >
          {t("notFound.body")}
        </EmptyState>
      </main>
      <SiteFooter />
    </>
  );
}
