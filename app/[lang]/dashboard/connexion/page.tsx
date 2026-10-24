import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { EmailSignIn } from "./email-sign-in";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("dashboard");
  return { title: t("meta.login") };
}

// Connexion du patron par email (code à taper ou lien, Supabase Auth), sans mot de passe.
export default function LoginPage({ searchParams }: PageProps<"/[lang]/dashboard/connexion">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
      <Suspense fallback={<PageSpinner />}>
        <LoginWithParams searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LoginWithParams({ searchParams }: { searchParams: PageProps<"/[lang]/dashboard/connexion">["searchParams"] }) {
  const { erreur } = await searchParams;
  return <EmailSignIn mode="login" linkError={erreur === "lien"} />;
}
