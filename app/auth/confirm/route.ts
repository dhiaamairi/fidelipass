import { unstable_rethrow } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { verifyEmailLink } from "@/lib/auth/owner";
import { requireEnv } from "@/lib/db/client";
import { logError } from "@/lib/log";

// Types de lien acceptés : connexion et première inscription (« email » les couvre tous les deux).
const LINK_TYPES = new Set<EmailOtpType>(["email", "magiclink", "signup"]);

// Lien de l'email de connexion (/auth/confirm?token_hash=…&type=email) : vérifié côté serveur, il
// ouvre une session dans n'importe quel navigateur, puis le tableau de bord. Destination fixe : pas
// de redirection ouverte vers une adresse fournie.
export async function GET(request: Request): Promise<Response> {
  // Lire la requête en premier : avec cacheComponents, Next.js n'essaie plus de pré-calculer la route.
  const params = new URL(request.url).searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const appUrl = requireEnv("APP_URL");
  let target = `${appUrl}/dashboard/connexion?erreur=lien`;
  const headers = new Headers({ "Cache-Control": "no-store" });
  try {
    if (tokenHash && type && LINK_TYPES.has(type)) {
      const { ok, setCookies } = await verifyEmailLink(request, tokenHash, type);
      for (const cookie of setCookies) headers.append("Set-Cookie", cookie);
      if (ok) target = `${appUrl}/dashboard`;
    }
  } catch (error) {
    unstable_rethrow(error);
    logError("email_link_verify_failed", error);
  }
  headers.set("Location", target);
  return new Response(null, { status: 303, headers });
}
