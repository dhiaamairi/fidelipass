// Session du propriétaire : Supabase Auth (lien magique) via @supabase/ssr, lue dans les cookies.
// Les cookies rafraîchis par Supabase sont renvoyés à l'appelant pour être posés sur la réponse.
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";

export type OwnerUser = { id: string; email: string | null };
export type OwnerSession = { user: OwnerUser | null; setCookies: string[] };

function supabaseFor(request: Request, setCookies: string[]) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => parseCookieHeader(request.headers.get("cookie") ?? "").map((c) => ({ name: c.name, value: c.value ?? "" })),
      setAll: (cookies) => {
        for (const c of cookies) setCookies.push(serializeCookieHeader(c.name, c.value, c.options));
      },
    },
  });
}

// getUser() fait vérifier le jeton par Supabase (pas seulement décoder le cookie).
export async function resolveOwnerSession(request: Request): Promise<OwnerSession> {
  const setCookies: string[] = [];
  const supabase = supabaseFor(request, setCookies);
  if (!supabase) return { user: null, setCookies };
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { user: null, setCookies };
  return { user: { id: data.user.id, email: data.user.email ?? null }, setCookies };
}

// Retour du lien magique : échange du code contre une session (cookies posés par Supabase).
export async function exchangeMagicLinkCode(request: Request, code: string): Promise<{ ok: boolean; setCookies: string[] }> {
  const setCookies: string[] = [];
  const supabase = supabaseFor(request, setCookies);
  if (!supabase) return { ok: false, setCookies };
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  return { ok: !error, setCookies };
}
