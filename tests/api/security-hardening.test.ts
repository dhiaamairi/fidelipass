// Durcissement après l'audit de sécurité du 2026-10-24 : anti-robot sur l'envoi des codes de
// récupération, plafond quotidien de codes par commerce, en-têtes de sécurité, journal Apple limité.
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as otpSend } from "@/app/api/v1/public/otp/send/route";
import { POST as appleLog } from "@/app/api/wallet/apple/v1/log/route";
import nextConfig from "@/next.config";
import { OTP_MERCHANT_DAILY_LIMIT } from "@/lib/auth/otp";
import { otpCodes } from "@/lib/db/schema";
import { rateLimitKeys } from "@/lib/fraud/rateLimit";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));

setupTestDatabase();

let f: LoyaltyFixture; // Karim est déjà client (+33612345678)

beforeEach(async () => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  f = await createLoyaltyFixture();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const send = (body: Record<string, unknown> = {}) =>
  call(otpSend, { method: "POST", headers: { "x-forwarded-for": "198.51.100.70" }, body: { slug: f.slug, phone: "06 12 34 56 78", ...body } });

describe("envoi d'un code de récupération", () => {
  it("anti-robot refusé → 400 sur turnstileToken, aucun code créé", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "cle-secrete");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: false })));
    const res = await send({ turnstileToken: "jeton" });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "turnstileToken" }] } });
    expect(await superDb.select().from(otpCodes)).toHaveLength(0);
  });

  it("anti-robot accepté → code envoyé", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "cle-secrete");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: true })));
    expect((await send({ turnstileToken: "jeton" })).body).toEqual({ status: "sent" });
    expect(await superDb.select().from(otpCodes)).toHaveLength(1);
  });

  it(`plafond de ${OTP_MERCHANT_DAILY_LIMIT} demandes par commerce et par jour : même réponse, rien n'est envoyé`, async () => {
    const key = rateLimitKeys.merchant("otp-day", f.merchantId);
    await superDb.execute(sql`
      INSERT INTO rate_limits (key, window_start, count)
      VALUES (${key}, to_timestamp(floor(extract(epoch FROM now()) / 86400) * 86400), ${OTP_MERCHANT_DAILY_LIMIT})`);
    expect((await send()).body).toEqual({ status: "sent" });
    expect(await superDb.select().from(otpCodes)).toHaveLength(0);
  });
});

describe("en-têtes de sécurité", () => {
  it("aucune page dans le cadre d'un autre site, pas de devinette de type, caméra limitée au site", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const all = rules.find((rule) => rule.source === "/(.*)");
    const headers = new Map(all?.headers.map((h) => [h.key, h.value]));
    expect(headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Permissions-Policy")).toContain("camera=(self)");
  });
});

describe("journal des iPhone (route Apple sans authentification)", () => {
  it("au-delà de 60 envois par heure et par IP : ignorés sans rien journaliser", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const post = () =>
      appleLog(
        new Request("http://localhost/", { method: "POST", headers: { "x-forwarded-for": "198.51.100.71" }, body: JSON.stringify({ logs: ["erreur de test"] }) }),
        { params: Promise.resolve({}) },
      );
    for (let i = 0; i < 60; i++) expect((await post()).status).toBe(200);
    const logged = info.mock.calls.length;
    expect(logged).toBeGreaterThanOrEqual(60);
    expect((await post()).status).toBe(200);
    expect(info.mock.calls.length).toBe(logged);
  });
});
