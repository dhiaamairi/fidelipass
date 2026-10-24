// API du patron (SPEC §6.4) — session Supabase simulée, base réelle.
import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as activate } from "@/app/api/v1/devices/activate/route";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { POST as counterEarn } from "@/app/api/v1/counter/transactions/route";
import { PUT as putLocale } from "@/app/api/v1/dashboard/account/locale/route";
import { GET as getAccount, POST as createAccount } from "@/app/api/v1/dashboard/account/route";
import { GET as checkSlug } from "@/app/api/v1/dashboard/account/slug/route";
import { GET as atRisk } from "@/app/api/v1/dashboard/customers/at-risk/route";
import { GET as exportCsv } from "@/app/api/v1/dashboard/customers/export/route";
import { POST as adjustRoute } from "@/app/api/v1/dashboard/customers/[id]/adjustments/route";
import { DELETE as deleteCustomer, GET as customerDetail } from "@/app/api/v1/dashboard/customers/[id]/route";
import { GET as listCustomers } from "@/app/api/v1/dashboard/customers/route";
import { POST as searchCustomers } from "@/app/api/v1/dashboard/customers/search/route";
import { POST as pairingCode } from "@/app/api/v1/dashboard/devices/pairing-codes/route";
import { GET as listDevices, PATCH as patchDevice } from "@/app/api/v1/dashboard/devices/route";
import { GET as overview } from "@/app/api/v1/dashboard/overview/route";
import { GET as getProgram, PATCH as patchProgram } from "@/app/api/v1/dashboard/program/route";
import { GET as staffActivity } from "@/app/api/v1/dashboard/staff-activity/route";
import { GET as listStaff, PATCH as patchStaff, POST as createStaff } from "@/app/api/v1/dashboard/staff/route";
import { PATCH as patchStore, POST as createStore } from "@/app/api/v1/dashboard/stores/route";
import { hashPin, verifyPin } from "@/lib/auth/hashing";
import { DEFAULT_DESIGN } from "@/lib/card-design/schema";
import { CARD_TEMPLATES } from "@/lib/card-design/templates";
import { auditLogs, cards, customers, merchants, outboxEvents, programs, staff, subscriptions, transactions } from "@/lib/db/schema";
import { TERMS_VERSION } from "@/lib/legal/entity";
import { earn, redeem } from "@/lib/loyalty/transactions";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { owner, afterMock } = vi.hoisted(() => ({
  owner: { user: null as { id: string; email: string | null } | null, setCookies: [] as string[] },
  afterMock: vi.fn(),
}));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  resolveOwnerSession: async () => ({ user: owner.user, setCookies: owner.setCookies }),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: afterMock,
}));

setupTestDatabase();

let f: LoyaltyFixture;

beforeEach(async () => {
  afterMock.mockClear();
  owner.setCookies = [];
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100 });
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
});

describe("accès au tableau de bord", () => {
  it("sans session : 401 UNAUTHENTICATED ; connecté sans commerce : 401 ACCOUNT_SETUP_REQUIRED", async () => {
    owner.user = null;
    expect((await call(overview)).body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
    owner.user = { id: randomUUID(), email: "inconnu@exemple.fr" };
    const res = await call(overview);
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: "ACCOUNT_SETUP_REQUIRED" } });
  });

  it("les cookies rafraîchis par Supabase sont reposés sur la réponse", async () => {
    owner.setCookies = ["sb-access-token=nouveau; Path=/; HttpOnly"];
    const res = await call(overview);
    expect(res.headers.get("set-cookie")).toContain("sb-access-token=nouveau");
  });
});

describe("création du compte commerçant", () => {
  it("crée commerce, boutique et programme ; second appel → commerce existant", async () => {
    const userId = randomUUID();
    owner.user = { id: userId, email: "cafe@exemple.fr" };
    const res = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Café Atlas", rewardLabel: "Café offert", goal: 8 } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ slug: "cafe-atlas", status: "created" });
    const merchantId = String(res.body.merchantId);
    const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, merchantId));
    expect(merchant).toMatchObject({ ownerUserId: userId, ownerEmail: "cafe@exemple.fr", name: "Café Atlas" });
    const [program] = await superDb.select().from(programs).where(eq(programs.merchantId, merchantId));
    expect(program).toMatchObject({ goal: 8, rewardLabel: "Café offert", type: "stamps" });
    const events = await superDb.select().from(outboxEvents).where(eq(outboxEvents.merchantId, merchantId));
    expect(events.map((e) => e.kind)).toEqual(["wallet.google.class"]);

    const again = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Autre nom" } });
    expect(again.body).toMatchObject({ merchantId, status: "existing" });
    expect((await call(getAccount)).body).toMatchObject({ merchant: { name: "Café Atlas" }, subscription: null });
  });

  it("slug déjà pris : suffixe automatique, ou refus si l'adresse est demandée explicitement", async () => {
    owner.user = { id: randomUUID(), email: "a@exemple.fr" };
    await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Café Atlas" } });
    owner.user = { id: randomUUID(), email: "b@exemple.fr" };
    const second = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Café Atlas" } });
    expect(second.body.slug).toBe("cafe-atlas-2");
    owner.user = { id: randomUUID(), email: "b2@exemple.fr" };
    expect((await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Café Atlas" } })).body.slug).toBe("cafe-atlas-3");
    // Nom très long : l'adresse suffixée tient dans les 48 caractères.
    const long = "Boulangerie Pâtisserie du Grand Marché Central de la Ville";
    for (const email of ["l1@exemple.fr", "l2@exemple.fr"]) {
      owner.user = { id: randomUUID(), email };
      const res = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: long } });
      expect(String(res.body.slug).length).toBeLessThanOrEqual(48);
    }
    expect((await superDb.select({ slug: merchants.slug }).from(merchants)).map((m) => m.slug)).toContain("boulangerie-patisserie-du-grand-marche-central-2");
    owner.user = { id: randomUUID(), email: "c@exemple.fr" };
    const explicit = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Autre café", slug: "cafe-atlas" } });
    expect(explicit.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "slug" }] } });
  });

  it("langue du commerce : celle du tableau de bord à la création, puis celle choisie par le patron", async () => {
    owner.user = { id: randomUUID(), email: "baecker@exemple.de" };
    const created = await call(createAccount, { method: "POST", headers: { "accept-language": "de-DE,de;q=0.9" }, body: { acceptTerms: true, merchantName: "Bäckerei Atlas" } });
    const merchantId = String(created.body.merchantId);
    expect((await superDb.select().from(merchants).where(eq(merchants.id, merchantId)))[0]?.locale).toBe("de");
    // Textes par défaut du programme dans la langue du patron.
    const [program] = await superDb.select().from(programs).where(eq(programs.merchantId, merchantId));
    expect(program).toMatchObject({ name: "Treuekarte", rewardLabel: "Gratis-Prämie" });

    expect((await call(putLocale, { method: "PUT", body: { locale: "it" } })).body).toEqual({ locale: "it" });
    expect((await call(getAccount)).body).toMatchObject({ merchant: { locale: "it" } });
    const refused = await call(putLocale, { method: "PUT", headers: { cookie: "fp_locale=nl" }, body: { locale: "es" } });
    expect(refused.body).toMatchObject({ error: { code: "INVALID_INPUT", message: "Ongeldige gegevens" } });
  });

  it("type de commerce : la carte part du modèle du métier ; sans type, design par défaut", async () => {
    owner.user = { id: randomUUID(), email: "barbier@exemple.fr" };
    const barber = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Barbier Atlas", kind: "barber", rewardLabel: "Une coupe offerte" } });
    expect(barber.status).toBe(201);
    const [program] = await superDb.select().from(programs).where(eq(programs.merchantId, String(barber.body.merchantId)));
    expect(program?.design).toEqual(CARD_TEMPLATES.find((tpl) => tpl.id === "barbier")?.design);
    expect(program).toMatchObject({ rewardLabel: "Une coupe offerte", goal: 10 });

    owner.user = { id: randomUUID(), email: "autre@exemple.fr" };
    const other = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Atelier Atlas", kind: "generic" } });
    const [plain] = await superDb.select().from(programs).where(eq(programs.merchantId, String(other.body.merchantId)));
    expect(plain?.design).toEqual({});

    owner.user = { id: randomUUID(), email: "inconnu@exemple.fr" };
    const unknown = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Garage Atlas", kind: "garage-spatial" } });
    expect(unknown.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "kind" }] } });
  });

  it("vérification de l'adresse pendant la saisie : libre, prise (avec proposition), réservée, invalide", async () => {
    owner.user = null;
    expect((await call(checkSlug, { path: "/?value=cafe" })).body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });

    // Patron connecté sans commerce : la vérification marche déjà.
    owner.user = { id: randomUUID(), email: "neuf@exemple.fr" };
    expect((await call(checkSlug, { path: "/?value=Caf%C3%A9%20Atlas" })).body).toEqual({ slug: "cafe-atlas", available: true, reason: null, suggestion: null });
    const [existing] = await superDb.select({ slug: merchants.slug }).from(merchants).where(eq(merchants.id, f.merchantId));
    expect((await call(checkSlug, { path: `/?value=${existing?.slug}` })).body).toEqual({ slug: existing?.slug, available: false, reason: "taken", suggestion: `${existing?.slug}-2` });
    expect((await call(checkSlug, { path: "/?value=dashboard" })).body).toEqual({ slug: "dashboard", available: false, reason: "reserved", suggestion: "dashboard-2" });
    expect((await call(checkSlug, { path: "/?value=%C3%A9" })).body).toMatchObject({ available: false, reason: "invalid" });
    expect((await call(checkSlug, { path: "/" })).body).toMatchObject({ error: { code: "INVALID_INPUT" } });
  });

  it("une adresse demandée qui ne donne rien d'utilisable est refusée", async () => {
    owner.user = { id: randomUUID(), email: "tiret@exemple.fr" };
    const res = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Café tiret", slug: "--" } });
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "slug", message: "Adresse de commerce invalide" }] } });
  });

  it("les préfixes de langue et les pages de FidéliPass ne peuvent pas servir d'adresse de commerce", async () => {
    owner.user = { id: randomUUID(), email: "en@exemple.fr" };
    const res = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "English Café", slug: "en" } });
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "slug", message: "Adresse réservée, choisissez-en une autre" }] } });
    const auto = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Dashboard" } });
    expect(auto.body.slug).toBe("dashboard-2");
    for (const slug of ["mentions-legales", "conditions", "sous-traitance", "confidentialite"]) {
      owner.user = { id: randomUUID(), email: `${slug}@exemple.fr` };
      const legal = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Café légal", slug } });
      expect(legal.body, slug).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "slug" }] } });
    }
  });

  it("conditions générales et sous-traitance : acceptation obligatoire, date et version enregistrées", async () => {
    const userId = randomUUID();
    owner.user = { id: userId, email: "cgv@exemple.fr" };
    const refused = await call(createAccount, { method: "POST", body: { merchantName: "Café sans CGV" } });
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({
      error: { code: "INVALID_INPUT", fields: [{ path: "acceptTerms", message: "Acceptez les conditions générales pour continuer" }] },
    });
    const unchecked = await call(createAccount, { method: "POST", body: { acceptTerms: false, merchantName: "Café sans CGV" } });
    expect(unchecked.status).toBe(400);
    expect(await superDb.select().from(merchants).where(eq(merchants.ownerUserId, userId))).toHaveLength(0);

    const before = Date.now();
    const created = await call(createAccount, { method: "POST", body: { acceptTerms: true, merchantName: "Café avec CGV" } });
    expect(created.status).toBe(201);
    const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, String(created.body.merchantId)));
    expect(merchant?.termsVersion).toBe(TERMS_VERSION);
    expect(merchant?.termsAcceptedAt?.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });
});

describe("indicateurs", () => {
  it("inscrits, nouveaux, visites (hors bienvenue), récompenses, taux de retour", async () => {
    await earn(f.actor(), { cardToken: f.cardToken, method: "enroll" }); // bienvenue : pas une visite
    for (let i = 0; i < 10; i++) await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
    await redeem(f.actor(), { cardToken: f.cardToken, method: "scan" });
    // Le même client revient un autre jour : taux de retour 1 (1 client venu 2 jours sur 1).
    await superDb.update(transactions).set({ createdAt: sql`now() - interval '3 days'` }).where(eq(transactions.method, "enroll"));
    const res = await call(overview);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ customers: { total: 1, new: 1 }, visits: 10, rewards: 1, returnRate30d: 1 });
  });

  it("période invalide → 400", async () => {
    const res = await call(overview, { path: "/?from=2026-10-10T00:00:00Z&to=2026-10-01T00:00:00Z" });
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT" } });
  });
});

describe("programme (objectif figé sur les cartes existantes)", () => {
  it("modifier l'objectif ne change pas cards.goal ; la classe Google est mise à jour", async () => {
    expect((await call(getProgram)).body).toMatchObject({ goal: 10, rewardLabel: "Coupe offerte" });
    const design = { ...DEFAULT_DESIGN, colors: { ...DEFAULT_DESIGN.colors, background: "#112233" } };
    const res = await call(patchProgram, { method: "PATCH", body: { goal: 5, rewardLabel: "Barbe offerte", design } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ goal: 5, rewardLabel: "Barbe offerte", design });
    const [card] = await superDb.select().from(cards).where(eq(cards.id, f.cardId));
    expect(card?.goal).toBe(10);
    const events = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "wallet.google.class"));
    expect(events).toHaveLength(1);
    expect(await superDb.select().from(auditLogs).where(eq(auditLogs.action, "program.update"))).toHaveLength(1);
  });

  it("aucune modification valable (le type ne se change pas) → 400", async () => {
    expect((await call(patchProgram, { method: "PATCH", body: { type: "points" } })).status).toBe(400);
  });
});

describe("clients", () => {
  async function insertCustomers(count: number) {
    // Par groupes de 5 dans la même milliseconde (microsecondes différentes) : piège de pagination.
    await superDb.insert(customers).values(
      Array.from({ length: count }, (_, i) => ({
        merchantId: f.merchantId,
        firstName: `Client${String(i).padStart(2, "0")}`,
        phoneE164: `+3361100${String(i).padStart(4, "0")}`,
        createdAt: sql`'2026-10-01T10:00:00.123Z'::timestamptz + make_interval(secs => ${Math.floor(i / 5)}) + ${i % 5} * interval '1 microsecond'`,
      })),
    );
  }

  it("pagination par curseur : chaque client une fois, sans trou, numéros masqués", async () => {
    await insertCustomers(25);
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await call(listCustomers, { path: `/?limit=10${cursor ? `&cursor=${cursor}` : ""}` });
      expect(res.status).toBe(200);
      const items = res.body.items as { id: string; phone: string }[];
      seen.push(...items.map((i) => i.id));
      for (const item of items) expect(item.phone).toMatch(/^\+\d{3}•+\d{2}$/);
      cursor = res.body.nextCursor as string | null;
      pages++;
    } while (cursor);
    expect(pages).toBe(3);
    expect(seen).toHaveLength(26); // 25 + Karim
    expect(new Set(seen).size).toBe(26);
  });

  it("recherche (POST, jamais dans l'URL) par prénom ou par téléphone saisi au format français", async () => {
    await insertCustomers(3);
    const search = (body: Record<string, unknown>) => call(searchCustomers, { method: "POST", body });
    expect(((await search({ search: "kar" })).body.items as unknown[]).length).toBe(1);
    const byPhone = await search({ search: "06 12 34 56 78" });
    expect(byPhone.body.items).toEqual([expect.objectContaining({ id: f.customerId, firstName: "Karim", balance: 0 })]);
    expect((await search({ search: "" })).body).toMatchObject({ error: { code: "INVALID_INPUT" } });
    expect((await call(listCustomers, { path: "/?cursor=faux" })).body).toMatchObject({ error: { code: "INVALID_INPUT" } });
  });

  it("fiche : téléphone complet, cartes et historique", async () => {
    await earn(f.actor(), { cardToken: f.cardToken, method: "scan" });
    const res = await call(customerDetail, { params: { id: f.customerId } });
    expect(res.body).toMatchObject({ firstName: "Karim", phoneE164: "+33612345678", cards: [{ id: f.cardId, balance: 1 }] });
    expect(res.body.history).toEqual([expect.objectContaining({ type: "earn", staffName: "Employé" })]);
  });

  it("ajustement : raison obligatoire, correction nulle refusée, journal et audit, idempotence", async () => {
    const post = (body: unknown, key?: string) =>
      call(adjustRoute, { method: "POST", params: { id: f.customerId }, body, headers: key ? { "idempotency-key": key } : {} });
    expect((await post({ delta: 3 })).body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "reason" }] } });
    expect((await post({ delta: 3, reason: "ok" })).status).toBe(400);
    expect((await post({ delta: 0, reason: "carte papier reprise" })).status).toBe(400);
    const key = randomUUID();
    const res = await post({ delta: 3, reason: "carte papier reprise" }, key);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ card: { balance: 3 }, replay: false });
    expect((await post({ delta: 3, reason: "carte papier reprise" }, key)).body).toMatchObject({ card: { balance: 3 }, replay: true });
    const [audit] = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "balance.adjust"));
    expect(audit?.actor).toBe(`owner:${owner.user?.id}`);
  });

  it("suppression = anonymisation, puis le client est introuvable", async () => {
    const res = await call(deleteCustomer, { method: "DELETE", params: { id: f.customerId } });
    expect(res.body).toEqual({ erased: true });
    expect((await call(customerDetail, { params: { id: f.customerId } })).body).toMatchObject({ error: { code: "CUSTOMER_NOT_FOUND" } });
  });

  it("export CSV : en-tête français, formules neutralisées, tracé dans l'audit", async () => {
    await superDb.insert(customers).values({ merchantId: f.merchantId, firstName: '=HYPERLINK("http://x")', phoneE164: "+33600000001" });
    const response = await exportCsv(new Request("http://localhost/"), { params: Promise.resolve({}) });
    expect(response.headers.get("content-type")).toContain("text/csv");
    const bytes = Buffer.from(await response.arrayBuffer());
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM UTF-8 pour Excel
    const csv = bytes.toString("utf8");
    expect(csv).toContain('"Prénom";"Téléphone"');
    expect(csv).toContain('"Karim";"+33612345678"');
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
    const [audit] = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "customers.export"));
    expect(audit?.metadata).toEqual({ rows: 2 });
  });

  it("clients à relancer : absents depuis plus de 30 jours", async () => {
    await superDb.update(customers).set({ lastVisitAt: sql`now() - interval '40 days'` }).where(eq(customers.id, f.customerId));
    const res = await call(atRisk);
    expect(res.body).toEqual([expect.objectContaining({ id: f.customerId, firstName: "Karim" })]);
    await superDb.update(customers).set({ lastVisitAt: sql`now() - interval '2 days'` }).where(eq(customers.id, f.customerId));
    expect((await call(atRisk)).body).toEqual([]);
  });
});

describe("équipe, boutiques, appareils", () => {
  it("employé créé avec un PIN haché, utilisable au comptoir ; PIN déjà pris → 409 (SPEC §13 test 15)", async () => {
    const res = await call(createStaff, { method: "POST", body: { name: "Nadia", pin: "2468", storeId: f.storeId } });
    expect(res.status).toBe(201);
    const [member] = await superDb.select().from(staff).where(eq(staff.id, String(res.body.id)));
    expect(member?.pinHash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPin(member?.pinHash ?? "", "2468")).toBe(true);
    const session = await call(login, { method: "POST", headers: counterHeaders(f.deviceToken, { idempotencyKey: false }), body: { pin: "2468" } });
    expect(session.status).toBe(201);

    const duplicate = await call(createStaff, { method: "POST", body: { name: "Copie", pin: f.staff.employee.pin } });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({ error: { code: "PIN_ALREADY_USED" } });
    expect((await call(patchStaff, { method: "PATCH", body: { id: String(res.body.id), pin: f.staff.owner.pin } })).status).toBe(409);
  });

  it("le même PIN dans un autre commerce est accepté", async () => {
    const other = await createLoyaltyFixture();
    await superDb.insert(staff).values({ merchantId: other.merchantId, name: "Ailleurs", pinHash: await hashPin("1357") });
    expect((await call(createStaff, { method: "POST", body: { name: "Homonyme", pin: "1357" } })).status).toBe(201);
  });

  it("réactiver un employé exige un nouveau PIN", async () => {
    const id = f.staff.inactive.id;
    expect((await call(patchStaff, { method: "PATCH", body: { id, active: true } })).body).toMatchObject({
      error: { code: "INVALID_INPUT", fields: [{ path: "pin" }] },
    });
    expect((await call(patchStaff, { method: "PATCH", body: { id, active: true, pin: "8642" } })).body).toMatchObject({ active: true });
    expect(((await call(listStaff)).body as unknown as unknown[]).length).toBe(4);
  });

  it("boutiques : création et modification ; boutique inconnue → 400", async () => {
    const created = await call(createStore, { method: "POST", body: { name: "Gare", address: "Place de la Gare", lat: 48.84, lng: 2.37 } });
    expect(created.status).toBe(201);
    expect((await call(patchStore, { method: "PATCH", body: { id: String(created.body.id), name: "Gare de Lyon" } })).body).toMatchObject({ name: "Gare de Lyon" });
    expect((await call(patchStore, { method: "PATCH", body: { id: randomUUID(), name: "X" } })).status).toBe(400);
  });

  it("code d'appairage : la tablette s'active avec ; révocation → DEVICE_REVOKED", async () => {
    const code = await call(pairingCode, { method: "POST", body: { storeId: f.storeId } });
    expect(code.status).toBe(201);
    expect(code.body.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const activated = await call(activate, { method: "POST", body: { pairingCode: String(code.body.code) } });
    expect(activated.status).toBe(201);

    const devices = (await call(listDevices)).body as unknown as { id: string }[];
    expect(devices).toHaveLength(2);
    await call(patchDevice, { method: "PATCH", body: { id: String(activated.body.deviceId), revoked: true } });
    const res = await call(login, {
      method: "POST",
      headers: counterHeaders(String(activated.body.deviceToken), { idempotencyKey: false }),
      body: { pin: f.staff.employee.pin },
    });
    expect(res.body).toMatchObject({ error: { code: "DEVICE_REVOKED" } });
    const other = await createLoyaltyFixture();
    expect((await call(pairingCode, { method: "POST", body: { storeId: other.storeId } })).status).toBe(400);
  });

  it("activité : alerte pour un employé au-delà de 3 × la moyenne des autres", async () => {
    const insert = (staffId: string, count: number) =>
      superDb.insert(transactions).values(
        Array.from({ length: count }, () => ({
          merchantId: f.merchantId,
          cardId: f.cardId,
          type: "earn" as const,
          delta: 1,
          method: "scan" as const,
          staffId,
          idempotencyKey: randomUUID(),
        })),
      );
    await insert(f.staff.employee.id, 12);
    await insert(f.staff.owner.id, 2);
    await insert(f.staff.otherStore.id, 2);
    const res = await call(staffActivity);
    const rows = res.body.staff as { id: string; earns: number; alert: boolean }[];
    expect(rows.find((r) => r.id === f.staff.employee.id)).toMatchObject({ earns: 12, alert: true });
    expect(rows.find((r) => r.id === f.staff.owner.id)).toMatchObject({ earns: 2, alert: false });
  });
});

describe("abonnement inactif (SPEC §10, CLAUDE.md règle 8)", () => {
  it("paused : écriture du tableau de bord → 402, lecture OK, comptoir et RGPD toujours possibles", async () => {
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "paused" });
    const write = await call(patchProgram, { method: "PATCH", body: { goal: 5 } });
    expect(write.status).toBe(402);
    expect(write.body).toMatchObject({ error: { code: "SUBSCRIPTION_INACTIVE" } });
    expect((await call(getProgram)).status).toBe(200);
    expect((await call(searchCustomers, { method: "POST", body: { search: "kar" } })).status).toBe(200); // lecture

    const session = await call(login, { method: "POST", headers: counterHeaders(f.deviceToken, { idempotencyKey: false }), body: { pin: f.staff.employee.pin } });
    const earned = await call(counterEarn, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session: String(session.body.sessionToken) }),
      body: { cardToken: f.cardToken },
    });
    expect(earned.status).toBe(201);
    expect((await call(deleteCustomer, { method: "DELETE", params: { id: f.customerId } })).body).toEqual({ erased: true });
  });

  it("canceled bloque aussi l'écriture ; past_due ne bloque rien", async () => {
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "canceled" });
    expect((await call(patchProgram, { method: "PATCH", body: { goal: 5 } })).status).toBe(402);
    await superDb.update(subscriptions).set({ status: "past_due" }).where(and(eq(subscriptions.merchantId, f.merchantId)));
    expect((await call(patchProgram, { method: "PATCH", body: { goal: 5 } })).status).toBe(200);
  });
});
