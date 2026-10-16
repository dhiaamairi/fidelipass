// Serveur de connexion local (npm run dev:auth) : la vraie bibliothèque Supabase y fait tout le
// parcours du patron — lien magique, échange du code, utilisateur, déconnexion — et le compte de
// démo retrouve l'identifiant que le seed donne à son commerce.
import type { AddressInfo } from "node:net";
import { createClient, type SupportedStorage } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDevAuthServer } from "@/scripts/dev-auth/server";
import { DEMO } from "@/scripts/seed/demo-account";

const links: { email: string; link: string }[] = [];
const server = createDevAuthServer({
  users: { [DEMO.ownerEmail]: DEMO.ownerUserId },
  appOrigin: "http://localhost:3000",
  onMagicLink: (email, link) => links.push({ email, link }),
});
let baseUrl = "";

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

// Un « navigateur » : la bibliothèque garde le vérificateur PKCE dans ce stockage.
function browser() {
  const store = new Map<string, string>();
  const storage: SupportedStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
    removeItem: (key) => void store.delete(key),
  };
  return createClient(baseUrl, "cle-locale", { auth: { flowType: "pkce", storage, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
}

async function magicLinkCode(client: ReturnType<typeof browser>, email: string): Promise<string> {
  const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: "http://localhost:3000/auth/callback", shouldCreateUser: true } });
  expect(error).toBeNull();
  const sent = links.filter((l) => l.email === email).at(-1);
  expect(sent?.link.startsWith("http://localhost:3000/auth/callback?code=")).toBe(true);
  return new URL(sent!.link).searchParams.get("code")!;
}

describe("serveur de connexion local", () => {
  it("lien magique → session du patron de démo, qui retrouve son commerce", async () => {
    const client = browser();
    const code = await magicLinkCode(client, DEMO.ownerEmail);
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    expect(error).toBeNull();
    expect(data.user?.id).toBe(DEMO.ownerUserId);
    const { data: me } = await client.auth.getUser();
    expect(me.user?.email).toBe(DEMO.ownerEmail);
    // Un lien ne sert qu'une fois.
    expect((await client.auth.exchangeCodeForSession(code)).error).not.toBeNull();
    await client.auth.signOut();
    expect((await client.auth.getUser()).data.user).toBeNull();
  });

  it("un nouvel email reçoit un compte neuf (création de commerce) ; un lien ouvert ailleurs est refusé", async () => {
    const code = await magicLinkCode(browser(), "nouveau@exemple.fr");
    // Autre navigateur : pas le même vérificateur PKCE.
    expect((await browser().auth.exchangeCodeForSession(code)).error).not.toBeNull();

    const client = browser();
    const { data } = await client.auth.exchangeCodeForSession(await magicLinkCode(client, "nouveau@exemple.fr"));
    expect(data.user?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(data.user?.id).not.toBe(DEMO.ownerUserId);
  });

  it("n'accepte les appels du navigateur que depuis l'application", async () => {
    const res = await fetch(`${baseUrl}/auth/v1/user`, { method: "OPTIONS", headers: { Origin: "http://localhost:3000" } });
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
    expect((await fetch(`${baseUrl}/auth/v1/otp`, { method: "POST", body: "{}" })).status).toBe(400);
  });
});
