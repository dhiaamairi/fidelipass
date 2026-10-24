// Avis Google et offres limitées (offre Pro) : réglage, affichage sur la carte, utilisation au
// comptoir, usage unique, rejeu, isolation entre commerces et journal non modifiable.
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { POST as useOfferRoute } from "@/app/api/v1/counter/offers/use/route";
import { GET as listOffersRoute, PATCH as patchOffer, POST as createOfferRoute } from "@/app/api/v1/dashboard/offers/route";
import { GET as getReviews, PUT as putReviews } from "@/app/api/v1/dashboard/reviews/route";
import { merchants, offerUses, subscriptions } from "@/lib/db/schema";
import { withMerchant } from "@/lib/db/tenant";
import { getCounterCard } from "@/lib/loyalty/cards";
import { getCustomerCard } from "@/lib/loyalty/public";
import { earn } from "@/lib/loyalty/transactions";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";
import { catchPgError, PG } from "../helpers/pg-error";

const { owner } = vi.hoisted(() => ({ owner: { user: null as { id: string; email: string | null } | null } }));
vi.mock("@/lib/auth/owner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/owner")>()),
  resolveOwnerSession: async () => ({ user: owner.user, setCookies: [] }),
}));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));

setupTestDatabase();

let f: LoyaltyFixture;

beforeEach(async () => {
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100 });
  const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
  owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
});

const essential = () => superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "essential", status: "active" });
const session = { customerId: "", merchantId: "" };
const customerCard = () => getCustomerCard({ ...session, customerId: f.customerId, merchantId: f.merchantId }, f.cardId);
const REVIEW = "https://g.page/r/CabcDEF123/review";

describe("avis Google", () => {
  it("seuls les liens Google sont acceptés ; l'offre Essentiel ne peut pas en poser, mais peut retirer", async () => {
    expect((await call(putReviews, { method: "PUT", body: { url: "https://exemple.fr/avis" } })).status).toBe(400);
    expect((await call(putReviews, { method: "PUT", body: { url: "http://g.page/r/x" } })).status).toBe(400);
    expect((await call(putReviews, { method: "PUT", body: { url: REVIEW } })).status).toBe(200);
    expect((await call(getReviews)).body).toEqual({ url: REVIEW, allowed: true });
    await essential();
    expect((await call(putReviews, { method: "PUT", body: { url: REVIEW } })).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
    expect((await call(putReviews, { method: "PUT", body: { url: null } })).status).toBe(200);
  });

  it("bouton sur la carte après 2 visites, jamais hors offre Pro", async () => {
    await call(putReviews, { method: "PUT", body: { url: REVIEW } });
    await earn(f.actor("employee"), { cardToken: f.cardToken, method: "scan" });
    expect((await customerCard()).review).toBeNull();
    await earn(f.actor("employee"), { cardToken: f.cardToken, method: "scan" });
    expect((await customerCard()).review).toEqual({ url: REVIEW });
    await essential();
    expect((await customerCard()).review).toBeNull();
  });
});

describe("offres limitées", () => {
  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  async function newOffer(body: Record<string, unknown> = {}) {
    const res = await call(createOfferRoute, { method: "POST", body: { title: "-10 % ce week-end", endsAt: inDays(3), ...body } });
    return res;
  }
  async function staffSession(): Promise<string> {
    const res = await call(login, { method: "POST", headers: counterHeaders(f.deviceToken, { idempotencyKey: false }), body: { pin: f.staff.employee.pin } });
    return String(res.body.sessionToken);
  }

  it("création (Pro) ; Essentiel refusé ; dates incohérentes refusées", async () => {
    expect((await newOffer()).status).toBe(201);
    expect((await newOffer({ startsAt: inDays(5), endsAt: inDays(2) })).status).toBe(400);
    expect((await newOffer({ endsAt: inDays(400) })).status).toBe(400);
    await essential();
    expect((await newOffer()).body).toMatchObject({ error: { code: "PLAN_UPGRADE_REQUIRED" } });
  });

  it("au comptoir : une fois par client, rejeu sans doublon ; visible sur la carte et la fiche du comptoir", async () => {
    const offer = (await newOffer()).body as { id: string };
    expect((await customerCard()).offers).toMatchObject([{ id: offer.id, used: false }]);
    const token = await staffSession();
    const key = crypto.randomUUID();
    const use = () => call(useOfferRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session: token, idempotencyKey: key }), body: { cardToken: f.cardToken, offerId: offer.id } });
    expect((await use()).status).toBe(201);
    expect((await use()).status).toBe(200); // même clé : rejoué, pas de seconde utilisation
    const again = await call(useOfferRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session: token }), body: { cardToken: f.cardToken, offerId: offer.id } });
    expect(again.body).toMatchObject({ error: { code: "OFFER_ALREADY_USED" } });
    expect(await superDb.select().from(offerUses)).toHaveLength(1);
    expect((await getCounterCard(f.merchantId, f.cardToken)).offers).toMatchObject([{ id: offer.id, used: true }]);
    expect((await call(listOffersRoute)).body).toMatchObject({ offers: [{ id: offer.id, uses: 1 }] });
  });

  it("offre arrêtée : plus utilisable ni affichée ; offre réutilisable : plusieurs fois", async () => {
    const stopped = (await newOffer()).body as { id: string };
    await call(patchOffer, { method: "PATCH", body: { id: stopped.id, stopped: true } });
    const token = await staffSession();
    const res = await call(useOfferRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session: token }), body: { cardToken: f.cardToken, offerId: stopped.id } });
    expect(res.body).toMatchObject({ error: { code: "OFFER_NOT_AVAILABLE" } });
    const open = (await newOffer({ oncePerCustomer: false })).body as { id: string };
    for (let i = 0; i < 2; i++) {
      const used = await call(useOfferRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session: token }), body: { cardToken: f.cardToken, offerId: open.id } });
      expect(used.status).toBe(201);
    }
    expect((await customerCard()).offers.map((o) => o.id)).toEqual([open.id]);
  });

  it("isolation : l'offre d'un autre commerce est introuvable ; le journal des utilisations ne se modifie pas", async () => {
    const other = await createLoyaltyFixture();
    const [merchant] = await superDb.select().from(merchants).where(eq(merchants.id, other.merchantId));
    owner.user = { id: merchant?.ownerUserId ?? "", email: merchant?.ownerEmail ?? null };
    const foreign = (await newOffer()).body as { id: string };
    owner.user = null;
    const token = await staffSession();
    const res = await call(useOfferRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session: token }), body: { cardToken: f.cardToken, offerId: foreign.id } });
    expect(res.body).toMatchObject({ error: { code: "OFFER_NOT_AVAILABLE" } });

    const [mine] = await superDb.select().from(merchants).where(eq(merchants.id, f.merchantId));
    owner.user = { id: mine?.ownerUserId ?? "", email: mine?.ownerEmail ?? null };
    const offer = (await newOffer({ oncePerCustomer: false })).body as { id: string };
    await call(useOfferRoute, { method: "POST", headers: counterHeaders(f.deviceToken, { session: token }), body: { cardToken: f.cardToken, offerId: offer.id } });
    expect(await catchPgError(() => withMerchant(f.merchantId, (tx) => tx.delete(offerUses)))).toBe(PG.insufficientPrivilege);
    expect(await catchPgError(() => withMerchant(f.merchantId, (tx) => tx.update(offerUses).set({ createdAt: sql`now()` })))).toBe(PG.insufficientPrivilege);
  });
});
