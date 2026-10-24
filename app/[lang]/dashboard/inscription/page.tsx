import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { EmailSignIn } from "../connexion/email-sign-in";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("dashboard");
  return { title: t("meta.signup") };
}

// Inscription du patron (boutons « Essayer » du site) : même email que la connexion, avec les
// textes de l'essai gratuit. Le commerce se crée juste après, à la première ouverture du tableau de bord.
export default function SignupPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
      <EmailSignIn mode="signup" />
    </main>
  );
}
