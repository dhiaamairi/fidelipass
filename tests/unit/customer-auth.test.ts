// Cookie client, chiffrement des codes SMS, Turnstile, envoi Brevo, gabarits.
import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearCustomerCookieHeader,
  customerCookieHeader,
  readCookie,
  readCustomerSession,
  signCustomerToken,
  verifyCustomerToken,
} from "@/lib/auth/customer";
import { verifyTurnstile } from "@/lib/auth/turnstile";
import { deriveKey } from "@/lib/crypto/keys";
import { seal, unseal } from "@/lib/crypto/seal";
import { sendSms } from "@/lib/messaging/sms";
import { renderSms } from "@/lib/messaging/templates";
import { PermanentOutboxError } from "@/lib/outbox/errors";
import { normalizePhone } from "@/lib/phone";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const session = { customerId: randomUUID(), merchantId: randomUUID() };

describe("cookie fp_customer", () => {
  it("signe puis vérifie la session (client + commerce)", async () => {
    expect(await verifyCustomerToken(await signCustomerToken(session))).toEqual(session);
  });

  it("refuse un jeton altéré, signé avec un autre secret ou expiré", async () => {
    const token = await signCustomerToken(session);
    expect(await verifyCustomerToken(`${token.slice(0, -2)}xx`)).toBeNull();

    vi.stubEnv("CUSTOMER_COOKIE_SECRET", "un-autre-secret-de-test-0123456789abcdef");
    expect(await verifyCustomerToken(token)).toBeNull();
    vi.unstubAllEnvs();

    const expired = await new SignJWT({ mid: session.merchantId })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(session.customerId)
      .setIssuer("fidelipass")
      .setAudience("fp_customer")
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(deriveKey("customer-cookie"));
    expect(await verifyCustomerToken(expired)).toBeNull();
  });

  it("refuse un jeton dont le contenu n'est pas une session valide", async () => {
    const forged = await new SignJWT({ mid: "pas-un-uuid" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(session.customerId)
      .setIssuer("fidelipass")
      .setAudience("fp_customer")
      .setExpirationTime("1h")
      .sign(deriveKey("customer-cookie"));
    expect(await verifyCustomerToken(forged)).toBeNull();
  });

  it("cookie httpOnly, Secure, SameSite=Lax, 1 an ; effacement à Max-Age=0", () => {
    expect(customerCookieHeader("abc")).toBe("fp_customer=abc; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax");
    expect(clearCustomerCookieHeader()).toContain("Max-Age=0");
  });

  it("lit le cookie parmi les autres", async () => {
    const token = await signCustomerToken(session);
    const request = new Request("http://localhost/", { headers: { cookie: `a=1; fp_customer=${token}; b=2` } });
    expect(readCookie(request, "b")).toBe("2");
    expect(await readCustomerSession(request)).toEqual(session);
    expect(await readCustomerSession(new Request("http://localhost/"))).toBeNull();
  });

  it("refuse de signer avec un secret absent ou trop court", async () => {
    vi.stubEnv("CUSTOMER_COOKIE_SECRET", "court");
    await expect(signCustomerToken(session)).rejects.toThrow("CUSTOMER_COOKIE_SECRET");
  });
});

describe("chiffrement des codes SMS", () => {
  it("chiffre et déchiffre, avec un résultat différent à chaque fois", () => {
    const a = seal('{"code":"123456"}');
    expect(a).not.toContain("123456");
    expect(seal('{"code":"123456"}')).not.toBe(a);
    expect(unseal(a)).toBe('{"code":"123456"}');
  });

  it("refuse un texte altéré", () => {
    const sealed = seal("secret");
    const [iv, tag, data] = sealed.split(".");
    expect(() => unseal([iv, tag, `${data}AA`].join("."))).toThrow();
  });
});

describe("Turnstile", () => {
  it("sans clé secrète (tests, développement) : vérification désactivée", async () => {
    expect(await verifyTurnstile(undefined, "203.0.113.1")).toBe(true);
  });

  it("sans clé secrète en production : configuration manquante signalée", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(verifyTurnstile("x", "203.0.113.1")).rejects.toThrow("TURNSTILE_SECRET_KEY");
  });

  it("avec clé secrète : appelle Cloudflare et suit sa réponse", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "cle-secrete");
    const fetchMock = vi.fn(async () => Response.json({ success: true }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await verifyTurnstile("jeton", "203.0.113.1")).toBe(true);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(init.body)).toContain("remoteip=203.0.113.1");

    fetchMock.mockImplementation(async () => Response.json({ success: false }));
    expect(await verifyTurnstile("jeton", "203.0.113.1")).toBe(false);
    expect(await verifyTurnstile(undefined, "203.0.113.1")).toBe(false);
    fetchMock.mockImplementation(async () => {
      throw new Error("réseau");
    });
    expect(await verifyTurnstile("jeton", "203.0.113.1")).toBe(false);
  });
});

describe("envoi des SMS (Brevo)", () => {
  it("POST /v3/transactionalSMS/send avec la clé dans l'en-tête api-key", async () => {
    vi.stubEnv("SMS_PROVIDER_API_KEY", "cle-brevo");
    vi.stubEnv("SMS_SENDER", "Barbier");
    const fetchMock = vi.fn(async () => Response.json({ messageId: 1 }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await sendSms("+33612345678", "Votre code est 123456", "otp");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/transactionalSMS/send");
    expect(new Headers(init.headers).get("api-key")).toBe("cle-brevo");
    expect(JSON.parse(String(init.body))).toEqual({
      sender: "Barbier",
      recipient: "+33612345678",
      content: "Votre code est 123456",
      type: "transactional",
      tag: "otp",
      unicodeEnabled: false,
    });
  });

  it("refus 400 : échec définitif ; erreur serveur : nouvel essai", async () => {
    vi.stubEnv("SMS_PROVIDER_API_KEY", "cle-brevo");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 400 })));
    await expect(sendSms("+33612345678", "x", "otp")).rejects.toBeInstanceOf(PermanentOutboxError);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    const error = await sendSms("+33612345678", "x", "otp").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(PermanentOutboxError);
  });

  it("fournisseur non branché : échec définitif", async () => {
    vi.stubEnv("SMS_PROVIDER_API_KEY", "cle");
    vi.stubEnv("SMS_PROVIDER", "twilio");
    await expect(sendSms("+33612345678", "x", "otp")).rejects.toBeInstanceOf(PermanentOutboxError);
  });

  it("sans clé en développement : SMS affiché dans le terminal, numéro masqué", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await sendSms("+33612345678", "Votre code est 123456", "otp");
    const logged = String(info.mock.calls[0]?.[0]);
    expect(logged).toContain("Votre code est 123456");
    expect(logged).not.toContain("612345678");
  });

  it("gabarit inconnu : échec définitif ; gabarit OTP rempli", () => {
    expect(() => renderSms("inconnu", {})).toThrow(PermanentOutboxError);
    expect(renderSms("otp", { merchant: "Barbier Démo", code: "042137" })).toContain("042137");
  });
});

describe("normalisation du téléphone", () => {
  it("format national du pays du commerce → E.164", () => {
    expect(normalizePhone("06 12 34 56 78", "FR")).toBe("+33612345678");
    expect(normalizePhone("0470 12 34 56", "BE")).toBe("+32470123456");
    expect(normalizePhone("+33 6 12 34 56 78", "BE")).toBe("+33612345678");
    expect(normalizePhone("123", "FR")).toBeNull();
  });
});
