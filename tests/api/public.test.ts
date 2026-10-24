// Parcours du client final (SPEC §5.5, §6.2, §9, §13 test 13) et inscription au comptoir.
import { and, desc, eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as counterEnroll } from "@/app/api/v1/counter/enrollments/route";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { GET as getCard } from "@/app/api/v1/public/cards/[id]/route";
import { POST as enroll } from "@/app/api/v1/public/enroll/route";
import { DELETE as deleteMe } from "@/app/api/v1/public/me/route";
import { GET as getMerchant } from "@/app/api/v1/public/merchants/[slug]/route";
import { POST as otpSend } from "@/app/api/v1/public/otp/send/route";
import { POST as otpVerify } from "@/app/api/v1/public/otp/verify/route";
import { signCustomerToken } from "@/lib/auth/customer";
import { unseal } from "@/lib/crypto/seal";
import { auditLogs, cards, customers, otpCodes, outboxEvents, programs, transactions } from "@/lib/db/schema";
import { earn } from "@/lib/loyalty/transactions";
import { dispatchOutbox } from "@/lib/outbox/dispatch";
import { eraseCustomer } from "@/lib/privacy/erase";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders, type ApiResponse } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { afterMock } = vi.hoisted(() => ({ afterMock: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: afterMock,
}));

setupTestDatabase();

let f: LoyaltyFixture; // Karim est déjà client (+33612345678)

beforeEach(async () => {
  afterMock.mockClear();
  vi.spyOn(console, "info").mockImplementation(() => {});
  f = await createLoyaltyFixture({ welcomeStamps: 1 });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NEW_PHONE = "06 98 76 54 32";
const NEW_PHONE_E164 = "+33698765432";

const enrollWith = (body: Record<string, unknown>, ip = "198.51.100.20") =>
  call(enroll, {
    method: "POST",
    headers: { "x-forwarded-for": ip },
    body: { slug: f.slug, firstName: "Inès", phone: NEW_PHONE, ...body },
  });

function cookieFrom(res: ApiResponse): string {
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

async function cookieFor(customerId: string, merchantId: string): Promise<string> {
  return `fp_customer=${await signCustomerToken({ customerId, merchantId })}`;
}

async function lastOtpCode(): Promise<string> {
  const [event] = await superDb
    .select()
    .from(outboxEvents)
    .where(eq(outboxEvents.kind, "sms.send"))
    .orderBy(desc(outboxEvents.id))
    .limit(1);
  const sealed = (event?.payload as { sealed?: string } | undefined)?.sealed;
  if (!sealed) throw new Error("aucun SMS en attente");
  return (JSON.parse(unseal(sealed)) as { code: string }).code;
}

describe("GET /api/v1/public/merchants/{slug}", () => {
  it("renvoie le commerce et son programme ; slug inconnu → 404", async () => {
    const res = await call(getMerchant, { params: { slug: f.slug } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: "Comptoir Test",
      slug: f.slug,
      program: { type: "stamps", goal: 10, rewardLabel: "Coupe offerte", welcomeStamps: 1 },
    });
    expect((await call(getMerchant, { params: { slug: "inconnu" } })).body).toMatchObject({
      error: { code: "MERCHANT_NOT_FOUND" },
    });
    expect((await call(getMerchant, { params: { slug: "Pas Un Slug" } })).status).toBe(400);
  });
});

describe("POST /api/v1/public/enroll", () => {
  it("crée le client, la carte (objectif figé), le tampon de bienvenue, l'outbox, et pose le cookie", async () => {
    const res = await enrollWith({});
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ cardId: expect.any(String), status: "created" });
    expect(res.headers.get("set-cookie")).toMatch(/^fp_customer=.+HttpOnly; Secure; SameSite=Lax$/);

    const [customer] = await superDb.select().from(customers).where(eq(customers.phoneE164, NEW_PHONE_E164));
    expect(customer).toMatchObject({ firstName: "Inès", consentMarketingAt: null });
    const [card] = await superDb.select().from(cards).where(eq(cards.id, String(res.body.cardId)));
    expect(card).toMatchObject({ customerId: customer?.id, goal: 10, balance: 1, status: "active" });
    expect(card?.qrToken).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(card?.appleAuthToken?.length).toBeGreaterThanOrEqual(16);

    const [welcome] = await superDb.select().from(transactions).where(eq(transactions.cardId, String(res.body.cardId)));
    expect(welcome).toMatchObject({ type: "earn", delta: 1, method: "enroll", staffId: null, idempotencyKey: `enroll:${card?.id}` });
    const kinds = (await superDb.select().from(outboxEvents)).map((e) => e.kind).sort();
    expect(kinds).toEqual(["message.welcome", "wallet.google.create"]);
    expect(afterMock).toHaveBeenCalledOnce();

    const sheet = await call(getCard, { headers: { cookie: cookieFrom(res) }, params: { id: String(res.body.cardId) } });
    expect(sheet.status).toBe(200);
    expect(sheet.body).toMatchObject({ firstName: "Inès", balance: 1, goal: 10, qrCode: `fp:${card?.qrToken}` });
  });

  it("anniversaire facultatif : jour et mois rangés sans l'année ; date impossible refusée", async () => {
    expect((await enrollWith({ birthday: { day: 31, month: 4 } })).status).toBe(400); // 31 avril
    expect((await enrollWith({ birthday: { day: 14 } })).status).toBe(400); // mois manquant
    expect((await enrollWith({ birthday: { day: 29, month: 2 } })).status).toBe(201);
    const [customer] = await superDb.select().from(customers).where(eq(customers.phoneE164, NEW_PHONE_E164));
    expect(customer?.birthday).toBe("2000-02-29");
  });

  it("consentement marketing coché : horodaté", async () => {
    await enrollWith({ consentMarketing: true });
    const [customer] = await superDb.select().from(customers).where(eq(customers.phoneE164, NEW_PHONE_E164));
    expect(customer?.consentMarketingAt).not.toBeNull();
  });

  it("numéro déjà inscrit : otp_required sans rien révéler, code SMS haché et chiffré", async () => {
    const res = await enrollWith({ phone: "06 12 34 56 78", firstName: "Usurpateur" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "otp_required" });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await superDb.select().from(customers)).toHaveLength(1);

    const code = await lastOtpCode();
    const [otp] = await superDb.select().from(otpCodes);
    expect(otp?.codeHash).not.toContain(code);
    const [sms] = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "sms.send"));
    expect(JSON.stringify(sms?.payload)).not.toContain(code);
  });

  it("deux inscriptions simultanées du même numéro : un seul client", async () => {
    const results = await Promise.all([enrollWith({}), enrollWith({})]);
    expect(results.map((r) => r.body.status).sort()).toEqual(["created", "otp_required"]);
    expect(await superDb.select().from(customers).where(eq(customers.phoneE164, NEW_PHONE_E164))).toHaveLength(1);
  });

  it("numéro invalide → 400 ; commerce inconnu ou sans programme actif → 404", async () => {
    expect((await enrollWith({ phone: "123456" })).body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "phone" }] } });
    expect((await enrollWith({ slug: "inconnu" })).body).toMatchObject({ error: { code: "MERCHANT_NOT_FOUND" } });
    await superDb.update(programs).set({ active: false }).where(eq(programs.id, f.programId));
    expect((await enrollWith({})).body).toMatchObject({ error: { code: "MERCHANT_NOT_FOUND" } });
  });

  it("anti-robot refusé → 400 sur turnstileToken", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "cle-secrete");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: false })));
    const res = await enrollWith({ turnstileToken: "jeton" });
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "turnstileToken" }] } });
  });

  it("10 inscriptions par heure et par IP", async () => {
    for (let i = 0; i < 10; i++) await enrollWith({ phone: "123456" }, "198.51.100.99");
    expect((await enrollWith({}, "198.51.100.99")).status).toBe(429);
  });
});

describe("codes SMS de récupération", () => {
  const send = (phone = "06 12 34 56 78", slug = f.slug) => call(otpSend, { method: "POST", body: { slug, phone } });
  const verify = (code: string, phone = "06 12 34 56 78", slug = f.slug) =>
    call(otpVerify, { method: "POST", body: { slug, phone, code } });

  it("client connu : code envoyé ; numéro inconnu : même réponse, rien n'est envoyé", async () => {
    expect((await send()).body).toEqual({ status: "sent" });
    expect(await superDb.select().from(otpCodes)).toHaveLength(1);
    expect((await send(NEW_PHONE)).body).toEqual({ status: "sent" });
    expect(await superDb.select().from(otpCodes)).toHaveLength(1);
    expect(await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "sms.send"))).toHaveLength(1);
  });

  it("3 codes par heure et par numéro", async () => {
    for (let i = 0; i < 3; i++) expect((await send()).status).toBe(200);
    const res = await send();
    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({ error: { code: "RATE_LIMITED" } });
  });

  it("code juste : cookie posé, la carte est accessible ; le code ne resert pas", async () => {
    await send();
    const code = await lastOtpCode();
    const res = await verify(code);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ cardId: f.cardId, status: "verified" });
    const sheet = await call(getCard, { headers: { cookie: cookieFrom(res) }, params: { id: f.cardId } });
    expect(sheet.body).toMatchObject({ firstName: "Karim" });
    expect((await verify(code)).body).toMatchObject({ error: { code: "OTP_INVALID" } });
  });

  it("code faux → OTP_INVALID ; après 5 essais, même le bon code est refusé", async () => {
    await send();
    const code = await lastOtpCode();
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) expect((await verify(wrong)).body).toMatchObject({ error: { code: "OTP_INVALID" } });
    expect((await verify(code)).body).toMatchObject({ error: { code: "OTP_INVALID" } });
  });

  it("code expiré → OTP_EXPIRED", async () => {
    await send();
    const code = await lastOtpCode();
    await superDb.update(otpCodes).set({ expiresAt: sql`now() - interval '1 second'` });
    expect((await verify(code)).body).toMatchObject({ error: { code: "OTP_EXPIRED" } });
  });

  it("un code d'un commerce ne vaut pas chez un autre (même numéro)", async () => {
    const other = await createLoyaltyFixture();
    await send();
    expect((await verify(await lastOtpCode(), "06 12 34 56 78", other.slug)).body).toMatchObject({
      error: { code: "OTP_INVALID" },
    });
  });

  it("l'outbox envoie le SMS via Brevo avec le code, puis efface le numéro", async () => {
    vi.stubEnv("SMS_PROVIDER_API_KEY", "cle-brevo");
    const fetchMock = vi.fn(async () => Response.json({ messageId: 1 }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await send();
    const code = await lastOtpCode();
    expect(await dispatchOutbox()).toMatchObject({ done: 1 });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { recipient: string; content: string };
    expect(body.recipient).toBe("+33612345678");
    expect(body.content).toBe(`Comptoir Test : votre code est ${code}. Valable 10 minutes. Ne le communiquez à personne.`);
    const [sms] = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "sms.send"));
    expect(sms?.payload).toEqual({ template: "otp" });
  });
});

describe("GET /api/v1/public/cards/{id}", () => {
  it("sans cookie ou cookie altéré → 401", async () => {
    expect((await call(getCard, { params: { id: f.cardId } })).status).toBe(401);
    const res = await call(getCard, { headers: { cookie: "fp_customer=faux" }, params: { id: f.cardId } });
    expect(res.body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
  });

  it("cookie d'un commerce A sur une carte de B → CARD_NOT_FOUND", async () => {
    const b = await createLoyaltyFixture();
    const res = await call(getCard, { headers: { cookie: await cookieFor(f.customerId, f.merchantId) }, params: { id: b.cardId } });
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: { code: "CARD_NOT_FOUND" } });
  });

  it("indique les Wallets configurés (boutons d'ajout proposés seulement pour eux)", async () => {
    const cookie = await cookieFor(f.customerId, f.merchantId);
    vi.stubEnv("GOOGLE_WALLET_PUBLISHED", "1");
    const res = await call(getCard, { headers: { cookie }, params: { id: f.cardId } });
    expect(res.body).toMatchObject({ wallets: { apple: false, google: false } });
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "3388000000012345678");
    vi.stubEnv("GOOGLE_SA_EMAIL", "wallet@test.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_SA_PRIVATE_KEY", "clé-de-test");
    const configured = await call(getCard, { headers: { cookie }, params: { id: f.cardId } });
    expect(configured.body).toMatchObject({ wallets: { apple: false, google: true } });
  });

  it("Google Wallet en mode démo (accès en publication pas encore accordé) : bouton caché", async () => {
    const cookie = await cookieFor(f.customerId, f.merchantId);
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "3388000000012345678");
    vi.stubEnv("GOOGLE_SA_EMAIL", "wallet@test.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_SA_PRIVATE_KEY", "clé-de-test");
    vi.stubEnv("GOOGLE_WALLET_PUBLISHED", "");
    const demo = await call(getCard, { headers: { cookie }, params: { id: f.cardId } });
    expect(demo.body).toMatchObject({ wallets: { apple: false, google: false } });
    vi.stubEnv("GOOGLE_WALLET_PUBLISHED", "true"); // seule la valeur 1 compte
    const notOne = await call(getCard, { headers: { cookie }, params: { id: f.cardId } });
    expect(notOne.body).toMatchObject({ wallets: { google: false } });
  });

  it("la carte d'un autre client du même commerce → CARD_NOT_FOUND", async () => {
    const created = await enrollWith({});
    const res = await call(getCard, { headers: { cookie: await cookieFor(f.customerId, f.merchantId) }, params: { id: String(created.body.cardId) } });
    expect(res.body).toMatchObject({ error: { code: "CARD_NOT_FOUND" } });
  });
});

describe("DELETE /api/v1/public/me (SPEC §13 test 13)", () => {
  it("anonymise le client, garde les transactions, expire la carte, efface le cookie", async () => {
    await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
    await call(otpSend, { method: "POST", body: { slug: f.slug, phone: "06 12 34 56 78" } });
    const res = await call(deleteMe, { method: "DELETE", headers: { cookie: await cookieFor(f.customerId, f.merchantId) } });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");

    const [customer] = await superDb.select().from(customers).where(eq(customers.id, f.customerId));
    expect(customer).toMatchObject({
      firstName: "Client supprimé",
      phoneE164: `deleted:${f.customerId}`,
      birthday: null,
      consentMarketingAt: null,
    });
    expect(customer?.deletedAt).not.toBeNull();
    expect(await superDb.select().from(transactions).where(eq(transactions.cardId, f.cardId))).toHaveLength(1);
    expect((await superDb.select().from(cards).where(eq(cards.id, f.cardId)))[0]?.status).toBe("expired");
    expect(await superDb.select().from(otpCodes)).toHaveLength(0);
    expect(await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "sms.send"))).toHaveLength(0);
    const expire = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "wallet.update"));
    expect(expire.map((e) => e.payload)).toContainEqual({ cardId: f.cardId, reason: "expire" });
    const [audit] = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "customer.erase"));
    expect(audit?.actor).toBe(`customer:${f.customerId}`);

    const after = await call(getCard, { headers: { cookie: await cookieFor(f.customerId, f.merchantId) }, params: { id: f.cardId } });
    expect(after.body).toMatchObject({ error: { code: "CARD_NOT_FOUND" } });
    expect(await eraseCustomer(f.merchantId, f.customerId, "system")).toEqual({ erased: false });
  });

  it("le numéro est libéré : le client peut se réinscrire", async () => {
    await eraseCustomer(f.merchantId, f.customerId, "system");
    expect((await enrollWith({ phone: "06 12 34 56 78" })).body).toMatchObject({ status: "created" });
  });
});

describe("POST /api/v1/counter/enrollments", () => {
  async function employeeSession(): Promise<string> {
    const res = await call(login, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { idempotencyKey: false }),
      body: { pin: f.staff.employee.pin },
    });
    return String(res.body.sessionToken);
  }

  it("nouveau client : 201, carte et tampon de bienvenue attribué à l'employé, sans téléphone en réponse", async () => {
    const session = await employeeSession();
    const res = await call(counterEnroll, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session }),
      body: { firstName: "Léa", phone: NEW_PHONE },
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "created", card: { firstName: "Léa", balance: 1, goal: 10 } });
    expect(JSON.stringify(res.body)).not.toContain("698765432");
    const [welcome] = await superDb
      .select()
      .from(transactions)
      .where(and(eq(transactions.cardId, String(res.body.cardId)), eq(transactions.method, "enroll")));
    expect(welcome).toMatchObject({ staffId: f.staff.employee.id, deviceId: f.deviceId, storeId: f.storeId });
    const [customer] = await superDb.select().from(customers).where(eq(customers.phoneE164, NEW_PHONE_E164));
    expect(customer?.consentMarketingAt).toBeNull();
  });

  it("client déjà inscrit : 200 avec sa carte existante", async () => {
    const session = await employeeSession();
    const res = await call(counterEnroll, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session }),
      body: { firstName: "Karim", phone: "06 12 34 56 78" },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "existing", cardId: f.cardId, cardToken: f.cardToken });
  });
});
