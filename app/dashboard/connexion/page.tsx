import { Suspense } from "react";
import { PageSpinner } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata = { title: "Connexion" };

// Connexion du patron par lien magique (Supabase Auth), sans mot de passe.
export default function LoginPage({ searchParams }: PageProps<"/dashboard/connexion">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
      <Suspense fallback={<PageSpinner />}>
        <LoginWithParams searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function LoginWithParams({ searchParams }: { searchParams: PageProps<"/dashboard/connexion">["searchParams"] }) {
  const { erreur } = await searchParams;
  return <LoginForm linkError={erreur === "lien"} />;
}
