import { unstable_rethrow } from "next/navigation";
import { exchangeMagicLinkCode } from "@/lib/auth/owner";
import { requireEnv } from "@/lib/db/client";
import { logError } from "@/lib/log";

// Retour du lien magique Supabase : le code devient une session (cookies), puis direction le
// tableau de bord. Destination fixe : pas de redirection ouverte vers une adresse fournie.
export async function GET(request: Request): Promise<Response> {
  // Lire la requête en premier : avec cacheComponents, Next.js n'essaie plus de pré-calculer la route.
  const code = new URL(request.url).searchParams.get("code");
  const appUrl = requireEnv("APP_URL");
  let target = `${appUrl}/dashboard/connexion?erreur=lien`;
  const headers = new Headers({ "Cache-Control": "no-store" });
  try {
    if (code) {
      const { ok, setCookies } = await exchangeMagicLinkCode(request, code);
      for (const cookie of setCookies) headers.append("Set-Cookie", cookie);
      if (ok) target = `${appUrl}/dashboard`;
    }
  } catch (error) {
    unstable_rethrow(error);
    logError("magic_link_exchange_failed", error);
  }
  headers.set("Location", target);
  return new Response(null, { status: 303, headers });
}
