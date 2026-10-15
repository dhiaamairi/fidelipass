// Tableau de bord, suite : campagnes (groupes, quota de 2 par semaine, outbox), historique des
// opérations et infos du commerce. Session Supabase simulée, base réelle.
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PATCH as patchAccount } from "@/app/api/v1/dashboard/account/route";
import { GET as campaignsOverview, POST as sendCampaign } from "@/app/api/v1/dashboard/campaigns/route";
import { GET as history } from "@/app/api/v1/dashboard/transactions/route";
import { auditLogs, campaignDeliveries, campaigns, cards, customers, merchants, outboxEvents, subscriptions, transactions } from "@/lib/db/schema";
import { earn, voidTransaction } from "@/lib/loyalty/transactions";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call } from "../helpers/http";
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
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100, balance: 8 });
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
});

const consent = () => superDb.update(customers).set({ consentMarketingAt: new Date() }).where(eq(customers.id, f.customerId));
const send = (body: Record<string, unknown>) =>
  call(sendCampaign, { method: "POST", body: { segment: "all", header: "Double tampon", body: "Ce week-end, chaque passage compte double ({balance} / {goal}).", ...body } });

describe("campagnes", () => {
  it("envoi à un groupe : campagne, livraisons, lots dans l'outbox, audit ; seuls les clients consentants", async () => {
    expect((await send({})).body).toMatchObject({ error: { code: "CAMPAIGN_NO_RECIPIENTS" } }); // pas d'accord pour les offres
    await consent();
    const res = await send({});
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ recipients: 1 });
    const [campaign] = await superDb.select().from(campaigns);
    expect(campaign).toMatchObject({ kind: "broadcast", segment: "all", recipients: 1, header: "Double tampon" });
    expect(await superDb.select().from(campaignDeliveries)).toHaveLength(1);
    const [batch] = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "campaign.batch"));
    expect(batch?.payload).toEqual({ campaignId: campaign?.id, cardIds: [f.cardId] });
    const [audit] = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "campaign.send"));
    expect(audit?.metadata).toEqual({ segment: "all", recipients: 1 }); // jamais de prénom ni de téléphone
    expect(afterMock).toHaveBeenCalledOnce();
  });

  it("groupes : proches d'une récompense, récompense disponible, nouveaux, à risque", async () => {
    await consent();
    const audience = async () => (await call(campaignsOverview)).body.audience as Record<string, number>;
    // Solde 8 sur 10 : il manque 2 tampons (20 % de l'objectif) → proche ; carte créée aujourd'hui → nouvelle.
    expect(await audience()).toMatchObject({ all: 1, new: 1, near_reward: 1, reward_ready: 0, at_risk: 0, loyal: 0 });
    await superDb.update(cards).set({ balance: 10 }).where(eq(cards.id, f.cardId));
    await superDb.update(customers).set({ lastVisitAt: sql`now() - interval '40 days'` }).where(eq(customers.id, f.customerId));
    await superDb.update(cards).set({ createdAt: sql`now() - interval '60 days'` }).where(eq(cards.id, f.cardId));
    expect(await audience()).toMatchObject({ all: 1, new: 0, near_reward: 0, reward_ready: 1, at_risk: 1 });
    expect((await send({ segment: "near_reward" })).body).toMatchObject({ error: { code: "CAMPAIGN_NO_RECIPIENTS" } });
    expect((await send({ segment: "at_risk" })).status).toBe(201);
  });

  it("deux campagnes par semaine au plus : la troisième est refusée avec le délai d'attente", async () => {
    await consent();
    expect((await send({})).status).toBe(201);
    expect((await send({})).status).toBe(201);
    const third = await send({});
    expect(third.status).toBe(409);
    expect(third.body).toMatchObject({ error: { code: "CAMPAIGN_QUOTA_REACHED" } });
    expect((third.body.error as { retryAfter: number }).retryAfter).toBeGreaterThan(6 * 86_400);
    const overview = await call(campaignsOverview);
    expect(overview.body.quota).toMatchObject({ limit: 2, used: 2, nextSlotAt: expect.any(String) });
    // Une campagne d'il y a 8 jours ne compte plus ; les relances automatiques ne comptent pas.
    await superDb.update(campaigns).set({ createdAt: sql`now() - interval '8 days'` });
    await superDb.insert(campaigns).values({ merchantId: f.merchantId, kind: "winback", header: "Vous nous manquez !", body: "…" });
    expect((await send({})).status).toBe(201);
  });

  it("clients revenus : un tampon dans les 7 jours qui suivent le message", async () => {
    await consent();
    await send({});
    await earn(f.actor("employee"), { cardToken: f.cardToken, method: "scan" });
    const [campaign] = (await call(campaignsOverview)).body.campaigns as { recipients: number; returned: number }[];
    expect(campaign).toMatchObject({ recipients: 1, returned: 1 });
  });

  it("message invalide → 400 ; abonnement résilié → 402, rien n'est envoyé", async () => {
    await consent();
    expect((await send({ header: "x" })).status).toBe(400);
    expect((await send({ body: "y".repeat(161) })).status).toBe(400);
    expect((await send({ segment: "vip" })).status).toBe(400);
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "pro", status: "canceled" });
    expect((await send({})).status).toBe(402);
    expect(await superDb.select().from(campaigns)).toHaveLength(0);
  });
});

describe("historique des opérations", () => {
  it("toutes les opérations, plus récentes d'abord, annulations comprises ; filtres employé et type", async () => {
    const first = await earn(f.actor("employee"), { cardToken: f.cardToken, method: "scan" });
    await earn(f.actor("owner"), { cardToken: f.cardToken, method: "phone" });
    await voidTransaction(f.actor("employee"), { transactionId: first.transactionId });
    const all = await call(history);
    expect(all.status).toBe(200);
    const items = all.body.items as { type: string; voided: boolean; method: string; staffName: string | null; customer: { firstName: string } }[];
    expect(items.map((i) => [i.type, i.method, i.voided])).toEqual([
      ["earn", "phone", false],
      ["earn", "scan", true],
      ["adjust", "dashboard", false], // solde de départ de la fixture
    ]);
    expect(items[0]?.customer.firstName).toBe("Karim");

    const byEmployee = await call(history, { path: `?staff=${f.staff.employee.id}` });
    expect((byEmployee.body.items as unknown[]).length).toBe(1);
    const adjustments = await call(history, { path: "?type=adjust" });
    expect((adjustments.body.items as unknown[]).length).toBe(1);
  });

  it("pagination par curseur ; curseur invalide → 400", async () => {
    for (let i = 0; i < 3; i++) await earn(f.actor("employee"), { cardToken: f.cardToken, method: "scan" });
    const page1 = await call(history, { path: "?limit=2" });
    expect((page1.body.items as unknown[]).length).toBe(2);
    const page2 = await call(history, { path: `?limit=2&cursor=${String(page1.body.nextCursor)}` });
    const ids = [...(page1.body.items as { id: string }[]), ...(page2.body.items as { id: string }[])].map((i) => i.id);
    expect(new Set(ids).size).toBe(4); // 3 tampons + solde de départ, sans doublon
    expect(page2.body.nextCursor).toBeNull();
    expect((await call(history, { path: "?cursor=n-importe-quoi" })).status).toBe(400);
  });

  it("isolation : les opérations d'un autre commerce n'apparaissent jamais", async () => {
    const other = await createLoyaltyFixture({ cooldownMinutes: 0 });
    await earn(other.actor("employee"), { cardToken: other.cardToken, method: "scan" });
    const items = (await call(history)).body.items as { customer: { id: string } }[];
    expect(items.every((i) => i.customer.id === f.customerId)).toBe(true);
    expect(await superDb.select().from(transactions)).toHaveLength(2); // le solde de départ de f et le tampon de l'autre commerce
  });
});

describe("infos du commerce", () => {
  it("nom et email du rapport : enregistrés, audit, cartes installées redessinées", async () => {
    const res = await call(patchAccount, { method: "PATCH", body: { name: "Barbier du Centre", ownerEmail: "Patron@Exemple.fr" } });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ name: "Barbier du Centre", ownerEmail: "patron@exemple.fr" });
    const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
    expect(merchant).toMatchObject({ name: "Barbier du Centre", ownerEmail: "patron@exemple.fr" });
    expect(await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "wallet.refresh"))).toHaveLength(1);
    const [audit] = await superDb.select().from(auditLogs).where(eq(auditLogs.action, "merchant.update"));
    expect(audit?.metadata).toEqual({ name: true, ownerEmail: true });
  });

  it("seul l'email change : pas de cartes redessinées ; rien à modifier ou email invalide → 400", async () => {
    expect((await call(patchAccount, { method: "PATCH", body: { ownerEmail: "nouveau@exemple.fr" } })).status).toBe(200);
    expect(await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "wallet.refresh"))).toHaveLength(0);
    expect((await call(patchAccount, { method: "PATCH", body: {} })).status).toBe(400);
    expect((await call(patchAccount, { method: "PATCH", body: { ownerEmail: "pas-un-email" } })).status).toBe(400);
    owner.user = { id: randomUUID(), email: "inconnu@exemple.fr" };
    expect((await call(patchAccount, { method: "PATCH", body: { name: "Pirate" } })).status).toBe(401);
  });
});
