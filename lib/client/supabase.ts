"use client";

import { createBrowserClient } from "@supabase/ssr";

// Client Supabase du navigateur (lien magique). La vérification de la session reste côté serveur
// (dashboardHandler) : ce client sert seulement à demander le lien et à se déconnecter.
export function supabaseBrowser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createBrowserClient(url, anonKey);
}
