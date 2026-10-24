// Lien de l'email de connexion du patron (/auth/confirm?token_hash=…) : vérifié par le serveur,
// il ouvre le tableau de bord dans n'importe quel navigateur. Supabase est simulé.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as confirm } from "@/app/auth/confirm/route";

const { link } = vi.hoisted(() => ({ link: { ok: true, calls: [] as { tokenHash: string; type: string }[] } }));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  verifyEmailLink: async (_request: Request, tokenHash: string, type: string) => {
    link.calls.push({ tokenHash, type });
    return { ok: link.ok, setCookies: link.ok ? ["sb-session=ok; Path=/; HttpOnly"] : [] };
  },
}));

beforeEach(() => {
  vi.stubEnv("APP_URL", "https://fidelipass.test");
  link.ok = true;
  link.calls = [];
});

describe("lien de connexion du patron", () => {
  it("lien valide : session posée puis tableau de bord", async () => {
    const res = await confirm(new Request("http://localhost/auth/confirm?token_hash=abc123&type=email"));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://fidelipass.test/dashboard");
    expect(res.headers.get("set-cookie")).toContain("sb-session=ok");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(link.calls).toEqual([{ tokenHash: "abc123", type: "email" }]);
  });

  it("lien périmé, type inconnu ou incomplet : page de connexion, sans redirection ouverte", async () => {
    link.ok = false;
    const expired = await confirm(new Request("http://localhost/auth/confirm?token_hash=perime&type=signup"));
    expect(expired.headers.get("location")).toBe("https://fidelipass.test/dashboard/connexion?erreur=lien");
    expect(expired.headers.get("set-cookie")).toBeNull();

    link.ok = true;
    for (const query of ["token_hash=abc&type=recovery", "type=email", "token_hash=abc", "token_hash=abc&type=email&next=https://pirate.example"]) {
      const res = await confirm(new Request(`http://localhost/auth/confirm?${query}`));
      const expected = query.includes("next=") ? "https://fidelipass.test/dashboard" : "https://fidelipass.test/dashboard/connexion?erreur=lien";
      expect(res.headers.get("location"), query).toBe(expected);
    }
    // Seul le lien complet et d'un type accepté a été vérifié.
    expect(link.calls.map((c) => c.type)).toEqual(["signup", "email"]);
  });
});
