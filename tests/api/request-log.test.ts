// Journal structuré par requête : champs attendus, et rien de personnel ni de secret.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getCard } from "@/app/api/v1/counter/cards/[cardToken]/route";
import { POST as findCustomer } from "@/app/api/v1/counter/customers/search/route";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { routeTemplate } from "@/lib/api/request-log";
import { setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

setupTestDatabase();

let f: LoyaltyFixture;
let session: string;
let lines: Record<string, unknown>[];

beforeEach(async () => {
  f = await createLoyaltyFixture();
  const res = await call(login, { method: "POST", headers: counterHeaders(f.deviceToken, { idempotencyKey: false }), body: { pin: f.staff.employee.pin } });
  session = String(res.body.sessionToken);
  vi.stubEnv("REQUEST_LOG", "1");
  lines = [];
  vi.spyOn(console, "info").mockImplementation((line: unknown) => {
    const parsed = JSON.parse(String(line)) as Record<string, unknown>;
    if (parsed.event === "request") lines.push(parsed);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("journal par requête", () => {
  it("une ligne JSON avec request_id, merchant_id, route, actor, durée, statut", async () => {
    const res = await call(getCard, {
      headers: { ...counterHeaders(f.deviceToken, { session, idempotencyKey: false }), "x-request-id": "req-123" },
      params: { cardToken: f.cardToken },
    });
    expect(res.headers.get("x-request-id")).toBe("req-123");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      request_id: "req-123",
      merchant_id: f.merchantId,
      method: "GET",
      actor: `staff:${f.staff.employee.id}`,
      status: 200,
      error_code: null,
    });
    expect(typeof lines[0]?.duration_ms).toBe("number");
  });

  it("ni jeton de carte dans la route, ni téléphone (paramètres de requête retirés)", async () => {
    await call(getCard, {
      path: `/api/v1/counter/cards/${f.cardToken}`,
      headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }),
      params: { cardToken: f.cardToken },
    });
    await call(findCustomer, {
      method: "POST",
      path: "/api/v1/counter/customers/search",
      body: { phone: "06 12 34 56 78" },
      headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }),
    });
    expect(lines.map((l) => l.route)).toEqual(["/api/v1/counter/cards/:id", "/api/v1/counter/customers/search"]);
    expect(JSON.stringify(lines)).not.toMatch(new RegExp(`${f.cardToken}|612345678|Karim`));
  });

  it("le code d'erreur métier est journalisé", async () => {
    await call(getCard, { headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }), params: { cardToken: "A".repeat(22) } });
    expect(lines[0]).toMatchObject({ status: 404, error_code: "CARD_NOT_FOUND" });
  });

  it("routeTemplate remplace UUID et jetons", () => {
    expect(routeTemplate("http://x/api/v1/public/cards/8f6c1f2e-3b1a-4c55-9d2e-0a1b2c3d4e5f/apple")).toBe("/api/v1/public/cards/:id/apple");
    expect(routeTemplate("http://x/api/v1/dashboard/overview?from=2026")).toBe("/api/v1/dashboard/overview");
  });
});
