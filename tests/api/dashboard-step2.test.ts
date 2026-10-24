// Étape 2 : règles bonus (comptoir, carte publique), automatisations réglables, groupes de clients,
// alertes, et contenu des offres (Essentiel / Pro). Session Supabase simulée, base réelle.
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getAccount } from "@/app/api/v1/dashboard/account/route";
import { GET as getAlerts } from "@/app/api/v1/dashboard/alerts/route";
import { GET as getAutomations, PATCH as patchAutomations } from "@/app/api/v1/dashboard/automations/route";
import { POST as sendCampaign } from "@/app/api/v1/dashboard/campaigns/route";
import { GET as listCustomersRoute } from "@/app/api/v1/dashboard/customers/route";
import { GET as getProgram, PATCH as patchProgram } from "@/app/api/v1/dashboard/program/route";
import { PATCH as patchStaff, POST as createStaffRoute } from "@/app/api/v1/dashboard/staff/route";
import { GET as getCard } from "@/app/api/v1/counter/cards/[cardToken]/route";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { POST as earnRoute } from "@/app/api/v1/counter/transactions/route";
import { GET as publicMerchant } from "@/app/api/v1/public/merchants/[slug]/route";
import { authenticateDevice } from "@/lib/auth/device";
import { DEFAULT_AUTOMATIONS } from "@/lib/automations/settings";
import { auditLogs, cards, customers, devices, merchants, otpCodes, outboxEvents, programs, staff, subscriptions, transactions } from "@/lib/db/schema";
import { runBirthdayForMerchant } from "@/lib/jobs/birthday";
import { runWinbackForMerchant } from "@/lib/jobs/winback";
import { enrollFromPublicPage } from "@/lib/loyalty/enroll";
import { dispatchOutbox } from "@/lib/outbox/dispatch";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { owner, afterMock } = vi.hoisted(() => ({
  owner: { user: null as { id: string; email: string | null } | null },
  afterMock: vi.fn(),
}));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  resolveOwnerSession: async () => ({ user: owner.user, setCookies: [] }),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: afterMock,
}));

setupTestDatabase();

let f: LoyaltyFixture;

beforeEach(async () => {
  afterMock.mockClear();
  vi.spyOn(console, "info").mockImplementation(() => {});
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100, goal: 10, balance: 2 });
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
});

const essential = () => superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "active" });
const everyDay = [0, 1, 2, 3, 4, 5, 6];

async function counterSession(): Promise<string> {
  const res = await call(login, { method: "POST", headers: counterHeaders(f.deviceToken, { idempotencyKey: false }), body: { pin: f.staff.employee.pin } });
  return String(res.body.sessionToken);
}

describe("offre en vigueur", () => {
  it("sans abonnement : Pro ; Essentiel : messages automatiques seulement, 3 employés", async () => {
    const account = await call(getAccount);
    expect(account.body).toMatchObject({
      plan: "pro",
      features: ["campaigns", "automations", "segments", "alerts", "counter_qr", "referral", "revenue", "reviews", "offers", "gift_cards"],
      staffLimit: null,
    });
    // État des services : des booléens seulement, jamais une valeur de variable d'environnement.
    expect(Object.values(account.body.integrations as Record<string, unknown>).every((v) => typeof v === "boolean")).toBe(true);
    await essential();
    expect((await call(getAccount)).body).toMatchObject({ plan: "essential", features: ["automations"], staffLimit: 3 });
  });

  it("Essentiel : campagnes, groupes et alertes refusés (403 PLAN_UPGRADE_REQUIRED)", async () => {
    await essential();
    await superDb.update(customers).set({ consentMarketingAt: new Date() }).where(eq(customers.id, f.customerId));
    const campaign = await call(sendCampaign, { method: "POST", body: { segment: "all", header: "Bonjour", body: "Un message" } });
    expect(campaign.status).toBe(403);
    expect(campaign.body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED", message: "Disponible avec l'offre Pro" } });
    expect((await call(listCustomersRoute, { path: "/?segment=loyal" })).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
    const all = await call(listCustomersRoute);
    expect(all.status).toBe(200);
    expect(all.body.counts).toBeNull();
    expect((await call(getAlerts)).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
  });

  it("Essentiel : 3 employés actifs au plus, à la création comme à la réactivation", async () => {
    await essential(); // la fixture a déjà 3 employés actifs et 1 inactif
    const created = await call(createStaffRoute, { method: "POST", body: { name: "Nouveau", pin: "4321" } });
    expect(created.status).toBe(403);
    expect(created.body).toMatchObject({ error: { code: "PLAN_LIMIT_REACHED" } });
    const reactivated = await call(patchStaff, { method: "PATCH", body: { id: f.staff.inactive.id, active: true, pin: "4321" } });
    expect(reactivated.body).toMatchObject({ error: { code: "PLAN_LIMIT_REACHED" } });
    // Un employé désactivé libère une place.
    expect((await call(patchStaff, { method: "PATCH", body: { id: f.staff.otherStore.id, active: false } })).status).toBe(200);
    expect((await call(createStaffRoute, { method: "POST", body: { name: "Nouveau", pin: "4321" } })).status).toBe(201);
    await superDb.update(subscriptions).set({ plan: "pro" }).where(eq(subscriptions.merchantId, f.merchantId));
    expect((await call(createStaffRoute, { method: "POST", body: { name: "Encore", pin: "8765" } })).status).toBe(201);
  });
});

describe("règles bonus", () => {
  it("enregistrées par le patron, refusées si incomplètes", async () => {
    const res = await call(patchProgram, { method: "PATCH", body: { bonusRules: [{ weekdays: [2, 4], multiplier: 2, from: "14:00", to: "17:00" }] } });
    expect(res.status).toBe(200);
    expect(res.body.bonusRules).toEqual([{ weekdays: [2, 4], multiplier: 2, from: "14:00", to: "17:00" }]);
    expect((await call(getProgram)).body.bonusRules).toHaveLength(1);
    const wrong = await call(patchProgram, { method: "PATCH", body: { bonusRules: [{ weekdays: [], multiplier: 2 }] } });
    expect(wrong.status).toBe(400);
    const tooLate = await call(patchProgram, { method: "PATCH", body: { bonusRules: [{ weekdays: [1], multiplier: 2, from: "18:00", to: "09:00" }] } });
    expect(tooLate.status).toBe(400);
    // Visible sur les cartes installées : elles sont redessinées.
    expect(await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "wallet.refresh"))).toHaveLength(1);
  });

  it("au comptoir : bonus annoncé sur la fiche, deux tampons d'un coup ; carte publique : règle affichée", async () => {
    await superDb.update(programs).set({ bonusRules: [{ weekdays: everyDay, multiplier: 2 }] }).where(eq(programs.id, f.programId));
    const session = await counterSession();
    const sheet = await call(getCard, { headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }), params: { cardToken: f.cardToken } });
    expect(sheet.body.bonus).toEqual({ multiplier: 2, until: null, label: "Double tampon aujourd'hui" });
    const res = await call(earnRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session }), body: { cardToken: f.cardToken } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ card: { balance: 4 } });
    const earned = await superDb.select({ delta: transactions.delta }).from(transactions).where(eq(transactions.type, "earn"));
    expect(earned.map((t) => t.delta)).toEqual([2]);

    const page = await call(publicMerchant, { params: { slug: f.slug } });
    expect((page.body.program as { bonuses: string[] }).bonuses).toEqual(["Double tampon tous les jours"]);
  });

  it("sans règle : un tampon, pas de bonus sur la fiche ; règle illisible ignorée", async () => {
    await superDb.update(programs).set({ bonusRules: [{ weekdays: "mardi", multiplier: 9 }] }).where(eq(programs.id, f.programId));
    const session = await counterSession();
    const sheet = await call(getCard, { headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }), params: { cardToken: f.cardToken } });
    expect(sheet.body.bonus).toBeNull();
    const res = await call(earnRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session }), body: { cardToken: f.cardToken } });
    expect(res.body).toMatchObject({ card: { balance: 3 } });
  });
});

describe("automatisations", () => {
  const patch = (body: unknown) => call(patchAutomations, { method: "PATCH", body });

  it("réglages par défaut, modification d'un message, audit sans contenu personnel", async () => {
    const res = await call(getAutomations);
    expect(res.body).toMatchObject({ settings: DEFAULT_AUTOMATIONS, plan: "pro", locked: [] });
    const saved = await patch({ winback: { ...DEFAULT_AUTOMATIONS.winback, days: 60, body: "{prenom}, on vous attend ({solde})." } });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ winback: { days: 60, body: "{prenom}, on vous attend ({solde})." }, welcome: DEFAULT_AUTOMATIONS.welcome });
    const [audit] = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "automations.update"));
    expect(audit?.metadata).toEqual({ kinds: ["winback"] });
  });

  it("entrées refusées : texte trop court, délai inconnu, rien à modifier", async () => {
    expect((await patch({ welcome: { enabled: true, header: "x", body: "Bonjour" } })).status).toBe(400);
    expect((await patch({ winback: { ...DEFAULT_AUTOMATIONS.winback, days: 12 } })).status).toBe(400);
    expect((await patch({})).status).toBe(400);
  });

  it("Essentiel (offres du 2026-10-24) : tous les messages automatiques réglables et envoyés", async () => {
    await essential();
    expect((await call(getAutomations)).body).toMatchObject({ plan: "essential", locked: [] });
    expect((await patch({ welcome: { ...DEFAULT_AUTOMATIONS.welcome, enabled: false } })).status).toBe(200);
    expect((await patch({ birthday: { ...DEFAULT_AUTOMATIONS.birthday, enabled: true } })).status).toBe(200);
    await superDb.update(customers).set({ consentMarketingAt: new Date(), birthday: "2000-03-14", lastVisitAt: sql`now() - interval '40 days'` }).where(eq(customers.id, f.customerId));
    expect((await runBirthdayForMerchant(f.merchantId, { month: 3, day: 14, leapYear: false })).cards).toBe(1);
    expect((await runWinbackForMerchant(f.merchantId)).cards).toBe(1);
  });

  it("bienvenue coupée : rien au dos de la carte ; texte personnalisé : rempli avec le prénom", async () => {
    await patch({ welcome: { ...DEFAULT_AUTOMATIONS.welcome, enabled: false } });
    const first = await enrollFromPublicPage(f.merchantId, { firstName: "Nora", phone: "0611223344", consentMarketing: false });
    await dispatchOutbox();
    const card = async (id: string) => (await superDb.select({ lastMessage: cards.lastMessage }).from(cards).where(eq(cards.id, id)))[0]?.lastMessage;
    if (first.status !== "created") throw new Error("inscription attendue");
    expect(await card(first.cardId)).toBeNull();

    await patch({ welcome: { enabled: true, header: "Salut {prenom}", body: "{prenom}, bienvenue chez {commerce} !" } });
    const second = await enrollFromPublicPage(f.merchantId, { firstName: "Inès", phone: "0611223355", consentMarketing: false });
    await dispatchOutbox();
    if (second.status !== "created") throw new Error("inscription attendue");
    expect(await card(second.cardId)).toBe("Inès, bienvenue chez Comptoir Test !");
  });

  it("relance : délai choisi par le patron, texte rempli carte par carte ; anniversaire coupé", async () => {
    await superDb.update(customers).set({ consentMarketingAt: new Date(), birthday: "2000-03-14", lastVisitAt: sql`now() - interval '45 days'` }).where(eq(customers.id, f.customerId));
    await patch({ winback: { ...DEFAULT_AUTOMATIONS.winback, days: 60, header: "On pense à vous", body: "{prenom}, votre carte : {solde}." } });
    expect((await runWinbackForMerchant(f.merchantId)).cards).toBe(0); // 45 jours < 60
    await superDb.update(customers).set({ lastVisitAt: sql`now() - interval '61 days'` }).where(eq(customers.id, f.customerId));
    expect((await runWinbackForMerchant(f.merchantId)).cards).toBe(1);
    await dispatchOutbox();
    const [card] = await superDb.select({ lastMessage: cards.lastMessage }).from(cards).where(eq(cards.id, f.cardId));
    expect(card?.lastMessage).toBe("Karim, votre carte : 2 / 10.");

    await patch({ birthday: { ...DEFAULT_AUTOMATIONS.birthday, enabled: false } });
    expect((await runBirthdayForMerchant(f.merchantId, { month: 3, day: 14, leapYear: false })).cards).toBe(0);
  });
});

describe("groupes de clients", () => {
  it("filtre et taille de chaque groupe (tous les clients, accord ou non)", async () => {
    const res = await call(listCustomersRoute, { path: "/?segment=new" });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.counts).toMatchObject({ all: 1, new: 1, loyal: 0, near_reward: 0, reward_ready: 0, at_risk: 0, lapsed: 0 });
    await superDb.update(customers).set({ lastVisitAt: sql`now() - interval '70 days'` }).where(eq(customers.id, f.customerId));
    expect((await call(listCustomersRoute, { path: "/?segment=lapsed" })).body.items).toHaveLength(1);
    expect((await call(listCustomersRoute, { path: "/?segment=reward_ready" })).body.items).toHaveLength(0);
    expect((await call(listCustomersRoute, { path: "/?segment=inconnu" })).status).toBe(400);
  });
});

describe("alertes", () => {
  it("carte créditée plus de 5 fois en 24 h, tablette bloquée deux fois, gros montant", async () => {
    const ops = Array.from({ length: 6 }, (_, i) => ({
      merchantId: f.merchantId,
      cardId: f.cardId,
      type: "earn" as const,
      delta: 1,
      method: "scan" as const,
      staffId: f.staff.employee.id,
      deviceId: f.deviceId,
      idempotencyKey: randomUUID(),
      createdAt: sql`now() - make_interval(hours => ${i})`,
    }));
    await superDb.insert(transactions).values(ops);
    await superDb.insert(auditLogs).values([
      { merchantId: f.merchantId, actor: "system", action: "device.locked", target: `device:${f.deviceId}` },
      { merchantId: f.merchantId, actor: "system", action: "device.locked", target: `device:${f.deviceId}` },
      { merchantId: f.merchantId, actor: "system", action: "fraud.high_amount", target: `card:${f.cardId}`, metadata: { amount: 1500 } },
    ]);
    const res = await call(getAlerts);
    expect(res.status).toBe(200);
    const alerts = res.body.alerts as { kind: string; severity: string; count: number; customer?: { firstName: string } }[];
    expect(alerts.find((a) => a.kind === "card_volume")).toMatchObject({ severity: "high", count: 6, customer: { firstName: "Karim" } });
    expect(alerts.find((a) => a.kind === "pin_locks")).toMatchObject({ severity: "high", count: 2 });
    expect(alerts.find((a) => a.kind === "high_amount")).toMatchObject({ amount: 1500 });
    expect(JSON.stringify(res.body)).not.toContain("612345678"); // jamais de téléphone
  });

  it("5 opérations en 24 h : pas d'alerte ; rien d'inhabituel : liste vide", async () => {
    await superDb.insert(transactions).values(
      Array.from({ length: 5 }, () => ({
        merchantId: f.merchantId,
        cardId: f.cardId,
        type: "earn" as const,
        delta: 1,
        method: "scan" as const,
        idempotencyKey: randomUUID(),
      })),
    );
    expect((await call(getAlerts)).body).toEqual({ days: 7, alerts: [] });
  });

  it("tablette révoquée qui insiste : une trace par heure, alerte haute", async () => {
    await superDb.update(devices).set({ revokedAt: new Date() }).where(eq(devices.id, f.deviceId));
    for (let i = 0; i < 3; i++) await expect(authenticateDevice(`Bearer ${f.deviceToken}`)).rejects.toMatchObject({ code: "DEVICE_REVOKED" });
    expect(await superDb.select().from(auditLogs).where(eq(auditLogs.action, "device.revoked_attempt"))).toHaveLength(1);
    const alerts = (await call(getAlerts)).body.alerts as { kind: string; severity: string }[];
    expect(alerts).toEqual([expect.objectContaining({ kind: "revoked_device", severity: "high" })]);
  });

  it("pic de codes SMS et employé qui annule souvent", async () => {
    await superDb.insert(otpCodes).values(
      Array.from({ length: 12 }, () => ({ merchantId: f.merchantId, phoneE164: f.phone, codeHash: "x", expiresAt: new Date(Date.now() + 600_000) })),
    );
    await superDb.insert(transactions).values(
      Array.from({ length: 3 }, (_, i) => ({
        merchantId: f.merchantId,
        cardId: f.cardId,
        type: "earn" as const,
        delta: 1,
        method: "scan" as const,
        idempotencyKey: randomUUID(),
        createdAt: sql`now() - make_interval(days => ${i + 2})`,
        voidedAt: sql`now() - make_interval(days => ${i + 2})`,
        voidedBy: f.staff.employee.id,
      })),
    );
    const alerts = (await call(getAlerts)).body.alerts as { kind: string; count: number }[];
    expect(alerts.find((a) => a.kind === "otp_spike")).toMatchObject({ count: 12 });
    expect(alerts.find((a) => a.kind === "voids")).toMatchObject({ count: 3 });
  });

  it("isolation : les opérations d'un autre commerce n'apparaissent pas", async () => {
    const other = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100 });
    await superDb.insert(transactions).values(
      Array.from({ length: 8 }, () => ({
        merchantId: other.merchantId,
        cardId: other.cardId,
        type: "earn" as const,
        delta: 1,
        method: "scan" as const,
        idempotencyKey: randomUUID(),
      })),
    );
    await superDb.insert(staff).values({ merchantId: other.merchantId, name: "Ailleurs", role: "staff", pinHash: "x" });
    expect((await call(getAlerts)).body).toEqual({ days: 7, alerts: [] });
  });
});
