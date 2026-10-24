// Serveur de connexion local (npm run dev:auth) : la vraie bibliothèque Supabase y fait tout le
// parcours du patron — email de connexion, code à 6 chiffres ou lien, utilisateur, déconnexion — et
// le compte de démo retrouve l'identifiant que le seed donne à son commerce.
import type { AddressInfo } from "node:net";
import { createClient, type SupportedStorage } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDevAuthServer } from "@/scripts/dev-auth/server";
import { DEMO } from "@/scripts/seed/demo-account";

const sent: { email: string; link: string; code: string }[] = [];
const server = createDevAuthServer({
  users: { [DEMO.ownerEmail]: DEMO.ownerUserId },
  appOrigin: "http://localhost:3000",
  onMagicLink: (email, link, code) => sent.push({ email, link, code }),
});
let baseUrl = "";

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

// Un « navigateur », avec le même flux que l'application (PKCE).
function browser() {
  const store = new Map<string, string>();
  const storage: SupportedStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
    removeItem: (key) => void store.delete(key),
  };
  return createClient(baseUrl, "cle-locale", { auth: { flowType: "pkce", storage, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
}

async function requestEmail(client: ReturnType<typeof browser>, email: string) {
  const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: "http://localhost:3000/auth/callback", shouldCreateUser: true } });
  expect(error).toBeNull();
  const last = sent.filter((s) => s.email === email).at(-1)!;
  expect(last.code).toMatch(/^\d{6}$/);
  expect(last.link).toMatch(/^http:\/\/localhost:3000\/auth\/confirm\?token_hash=[0-9a-f]{64}&type=email$/);
  return { code: last.code, tokenHash: new URL(last.link).searchParams.get("token_hash")! };
}

describe("serveur de connexion local", () => {
  it("code à 6 chiffres → session du patron de démo, qui retrouve son commerce", async () => {
    const client = browser();
    const { code } = await requestEmail(client, DEMO.ownerEmail);
    const wrong = code === "000000" ? "000001" : "000000";
    expect((await client.auth.verifyOtp({ email: DEMO.ownerEmail, token: wrong, type: "email" })).error?.code).toBe("otp_expired");
    const { data, error } = await client.auth.verifyOtp({ email: DEMO.ownerEmail, token: code, type: "email" });
    expect(error).toBeNull();
    expect(data.user?.id).toBe(DEMO.ownerUserId);
    const { data: me } = await client.auth.getUser();
    expect(me.user?.email).toBe(DEMO.ownerEmail);
    // Un code ne sert qu'une fois.
    expect((await browser().auth.verifyOtp({ email: DEMO.ownerEmail, token: code, type: "email" })).error).not.toBeNull();
    await client.auth.signOut();
    expect((await client.auth.getUser()).data.user).toBeNull();
  });

  it("le lien marche dans un autre navigateur ; un nouvel email reçoit un compte neuf", async () => {
    const { tokenHash } = await requestEmail(browser(), "nouveau@exemple.fr");
    const elsewhere = browser();
    const { data, error } = await elsewhere.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
    expect(error).toBeNull();
    expect(data.user?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(data.user?.id).not.toBe(DEMO.ownerUserId);
    expect((await browser().auth.verifyOtp({ token_hash: tokenHash, type: "email" })).error).not.toBeNull();
  });

  it("un nouvel email remplace le précédent : seul le dernier code est valable", async () => {
    const client = browser();
    const first = await requestEmail(client, "deux@exemple.fr");
    const second = await requestEmail(client, "deux@exemple.fr");
    expect((await client.auth.verifyOtp({ token_hash: first.tokenHash, type: "email" })).error).not.toBeNull();
    expect((await client.auth.verifyOtp({ email: "deux@exemple.fr", token: second.code, type: "email" })).error).toBeNull();
  });

  it("n'accepte les appels du navigateur que depuis l'application", async () => {
    const res = await fetch(`${baseUrl}/auth/v1/user`, { method: "OPTIONS", headers: { Origin: "http://localhost:3000" } });
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
    expect((await fetch(`${baseUrl}/auth/v1/otp`, { method: "POST", body: "{}" })).status).toBe(400);
  });
});
