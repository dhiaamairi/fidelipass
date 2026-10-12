import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { assertCan, can } from "@/lib/auth/permissions";
import { renderEmail, sendEmail } from "@/lib/messaging/email";
import { PermanentOutboxError } from "@/lib/outbox/errors";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("matrice des rôles (dossier initial §10)", () => {
  it("un employé ne peut ni exporter, ni lire la liste des clients, ni corriger un solde", () => {
    expect(can("staff", "customers:export")).toBe(false);
    expect(can("staff", "customers:read")).toBe(false);
    expect(can("staff", "customers:adjust")).toBe(false);
    expect(can("staff", "transactions:create")).toBe(true);
  });

  it("un manager lit les clients et corrige un solde, mais n'exporte pas et ne gère pas l'abonnement", () => {
    expect(can("manager", "customers:read")).toBe(true);
    expect(can("manager", "customers:adjust")).toBe(true);
    expect(can("manager", "customers:export")).toBe(false);
    expect(can("manager", "billing:manage")).toBe(false);
  });

  it("le propriétaire peut tout ; assertCan lève FORBIDDEN sinon", () => {
    expect(can("owner", "customers:export")).toBe(true);
    expect(() => assertCan("staff", "customers:export")).toThrow(ApiError);
    try {
      assertCan("staff", "customers:export");
    } catch (error) {
      expect(error).toMatchObject({ status: 403, code: "FORBIDDEN" });
    }
  });
});

describe("emails au patron (Brevo)", () => {
  it("POST /v3/smtp/email avec l'expéditeur de EMAIL_FROM", async () => {
    vi.stubEnv("EMAIL_PROVIDER_API_KEY", "cle-brevo");
    vi.stubEnv("EMAIL_FROM", "FidéliPass <bonjour@fidelipass.fr>");
    const fetchMock = vi.fn(async () => Response.json({ messageId: "x" }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await sendEmail("patron@exemple.fr", "Objet", "Texte");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(new Headers(init.headers).get("api-key")).toBe("cle-brevo");
    expect(JSON.parse(String(init.body))).toEqual({
      sender: { name: "FidéliPass", email: "bonjour@fidelipass.fr" },
      to: [{ email: "patron@exemple.fr" }],
      subject: "Objet",
      textContent: "Texte",
    });
  });

  it("gabarits français ; gabarit inconnu → échec définitif", () => {
    expect(renderEmail("trial_will_end", { merchant: "Café Atlas", trialEnd: "12/11/2026" }).subject).toBe(
      "Café Atlas : votre essai FidéliPass se termine le 12/11/2026",
    );
    expect(() => renderEmail("inconnu", {})).toThrow(PermanentOutboxError);
  });

  it("sans clé en développement : affiché dans le terminal, adresse masquée", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await sendEmail("patron@exemple.fr", "Objet", "Texte");
    const logged = String(info.mock.calls[0]?.[0]);
    expect(logged).toContain("Objet");
    expect(logged).not.toContain("patron@exemple.fr");
  });
});
