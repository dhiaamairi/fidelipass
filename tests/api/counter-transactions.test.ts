// Routes du comptoir de l'étape 3 (SPEC §6.1), appelées avec de vrais jetons et sessions.
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getCard } from "@/app/api/v1/counter/cards/[cardToken]/route";
import { POST as findCustomer } from "@/app/api/v1/counter/customers/search/route";
import { POST as redeemRoute } from "@/app/api/v1/counter/redemptions/route";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { POST as earnRoute } from "@/app/api/v1/counter/transactions/route";
import { POST as voidRoute } from "@/app/api/v1/counter/transactions/[id]/void/route";
import { adjust } from "@/lib/loyalty/transactions";
import { setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

// after() n'existe que dans une vraie requête Next.js : on vérifie seulement qu'il est appelé.
const { afterMock } = vi.hoisted(() => ({ afterMock: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: afterMock,
}));

setupTestDatabase();

let f: LoyaltyFixture;
let employeeSession: string;
let ownerSession: string;

async function sessionFor(pin: string): Promise<string> {
  const res = await call(login, { method: "POST", headers: counterHeaders(f.deviceToken, { idempotencyKey: false }), body: { pin } });
  return String(res.body.sessionToken);
}

beforeEach(async () => {
  afterMock.mockClear();
  f = await createLoyaltyFixture({ goal: 3 });
  employeeSession = await sessionFor(f.staff.employee.pin);
  ownerSession = await sessionFor(f.staff.owner.pin);
});

const postEarn = (body: unknown, idempotencyKey?: string, session = employeeSession) =>
  call(earnRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session, idempotencyKey }), body });

describe("POST /api/v1/counter/transactions", () => {
  it("201 avec la réponse minimale, sans téléphone, puis déclenche l'outbox après la réponse", async () => {
    const res = await postEarn({ cardToken: f.cardToken });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      transactionId: expect.any(String),
      card: { firstName: "Karim", balance: 1, goal: 3, rewardAvailable: false, rewardLabel: "Coupe offerte" },
      replay: false,
    });
    expect(JSON.stringify(res.body)).not.toContain("612345678");
    expect(afterMock).toHaveBeenCalledOnce();
  });

  it("rejouer la même Idempotency-Key → 200, même transaction, replay, pas de nouvel envoi", async () => {
    const key = randomUUID();
    const first = await postEarn({ cardToken: f.cardToken }, key);
    const second = await postEarn({ cardToken: f.cardToken }, key);
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ transactionId: first.body.transactionId, replay: true });
    expect(afterMock).toHaveBeenCalledOnce();
  });

  it("accepte le contenu brut du QR (« fp:… »)", async () => {
    expect((await postEarn({ cardToken: `fp:${f.cardToken}` })).status).toBe(201);
  });

  it("délai non écoulé → 409 COOLDOWN_ACTIVE avec Retry-After", async () => {
    await postEarn({ cardToken: f.cardToken });
    const res = await postEarn({ cardToken: f.cardToken });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: { code: "COOLDOWN_ACTIVE", retryAfter: expect.any(Number) } });
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("jeton de carte invalide → 400, carte inconnue → 404", async () => {
    expect((await postEarn({ cardToken: "court" })).body).toMatchObject({ error: { code: "INVALID_INPUT" } });
    const res = await postEarn({ cardToken: "A".repeat(22) });
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: { code: "CARD_NOT_FOUND" } });
  });

  it("sans Idempotency-Key → 400", async () => {
    const res = await call(earnRoute, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session: employeeSession, idempotencyKey: false }),
      body: { cardToken: f.cardToken },
    });
    expect(res.body).toMatchObject({ error: { code: "IDEMPOTENCY_KEY_REQUIRED" } });
  });
});

describe("POST /api/v1/counter/redemptions et void", () => {
  it("récompense puis annulation par le patron", async () => {
    await adjust(
      { merchantId: f.merchantId, auditActor: "owner:test", staffId: null, idempotencyKey: randomUUID() },
      { cardId: f.cardId, delta: 3, reason: "solde de départ" },
    );
    const redeemed = await call(redeemRoute, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session: employeeSession }),
      body: { cardToken: f.cardToken },
    });
    expect(redeemed.status).toBe(201);
    expect(redeemed.body).toMatchObject({ card: { balance: 0, rewardAvailable: false } });

    const voided = await call(voidRoute, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session: ownerSession }),
      params: { id: String(redeemed.body.transactionId) },
    });
    expect(voided.status).toBe(200);
    expect(voided.body).toMatchObject({ voided: true, card: { balance: 3, rewardAvailable: true } });
    expect(afterMock).toHaveBeenCalledTimes(2);
  });

  it("un employé ne peut pas annuler l'opération d'un collègue → 403", async () => {
    const earned = await postEarn({ cardToken: f.cardToken }, undefined, ownerSession);
    const res = await call(voidRoute, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session: employeeSession }),
      params: { id: String(earned.body.transactionId) },
    });
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: { code: "FORBIDDEN" } });
  });

  it("identifiant d'annulation invalide → 400", async () => {
    const res = await call(voidRoute, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session: employeeSession }),
      params: { id: "pas-un-uuid" },
    });
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "id" }] } });
  });
});

describe("GET /api/v1/counter/cards/{cardToken}", () => {
  it("fiche : prénom, solde, objectif, récompense et 5 dernières opérations, sans téléphone", async () => {
    await postEarn({ cardToken: f.cardToken });
    const res = await call(getCard, {
      headers: counterHeaders(f.deviceToken, { session: employeeSession, idempotencyKey: false }),
      params: { cardToken: f.cardToken },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      cardToken: f.cardToken,
      firstName: "Karim",
      balance: 1,
      goal: 3,
      remaining: 2,
      rewardAvailable: false,
      programType: "stamps",
      recent: [{ type: "earn", delta: 1, voided: false, staffId: f.staff.employee.id, staffName: "Employé" }],
    });
    expect(JSON.stringify(res.body)).not.toContain("612345678");
  });
});

describe("POST /api/v1/counter/customers/search", () => {
  const search = (phone: string) =>
    call(findCustomer, {
      method: "POST",
      body: { phone },
      headers: counterHeaders(f.deviceToken, { session: employeeSession, idempotencyKey: false }),
    });

  it("retrouve le client avec un numéro saisi au format français", async () => {
    const res = await search("06 12 34 56 78");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ firstName: "Karim", cardToken: f.cardToken });
  });

  it("numéro inconnu → 404 CUSTOMER_NOT_FOUND ; numéro invalide → 400", async () => {
    expect((await search("06 99 99 99 99")).body).toMatchObject({ error: { code: "CUSTOMER_NOT_FOUND" } });
    expect((await search("123456")).body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "phone" }] } });
  });

  it("le même numéro chez un autre commerce n'est jamais renvoyé", async () => {
    const other = await createLoyaltyFixture(); // même téléphone, autre commerçant
    const res = await search("+33612345678");
    expect(res.body).toEqual({ firstName: "Karim", cardToken: f.cardToken });
    expect(res.body.cardToken).not.toBe(other.cardToken);
  });
});
