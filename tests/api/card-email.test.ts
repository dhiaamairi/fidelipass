// E-mail facultatif du client : inscription, messages de la carte par e-mail (bienvenue avec le lien
// de la carte, récompense, campagne), désinscription, code de récupération gratuit par e-mail.
// L'envoi Brevo est simulé.
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as setEmail } from "@/app/api/v1/public/me/email/route";
import { POST as unsubscribe } from "@/app/api/v1/public/email/unsubscribe/route";
import { GET as getCard } from "@/app/api/v1/public/cards/[id]/route";
import { POST as enroll } from "@/app/api/v1/public/enroll/route";
import { POST as otpSend } from "@/app/api/v1/public/otp/send/route";
import { verifyCardResumeToken } from "@/lib/auth/card-link";
import { signCustomerToken } from "@/lib/auth/customer";
import { signUnsubscribeToken } from "@/lib/auth/email-link";
import { unseal } from "@/lib/crypto/seal";
import { campaigns, cards, customers, outboxEvents } from "@/lib/db/schema";
import { outboxHandlers } from "@/lib/outbox/handlers";
import { eraseCustomer } from "@/lib/privacy/erase";
import { deliverCampaignBatch } from "@/lib/wallet/campaigns";
import { superDb, setupTestDatabase } from "../helpers/db";
import { call } from "../helpers/http";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { afterMock, sendEmail } = vi.hoisted(() => ({ afterMock: vi.fn(), sendEmail: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: afterMock }));
vi.mock("@/lib/messaging/email", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/messaging/email")>()), sendEmail }));

setupTestDatabase();

const APP_URL = "https://fidelipass.test";
let f: LoyaltyFixture;
let cookie: string;

beforeEach(async () => {
  sendEmail.mockReset();
  sendEmail.mockResolvedValue(undefined);
  vi.stubEnv("APP_URL", APP_URL);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  f = await createLoyaltyFixture({ cooldownMinutes: 0, maxPerDay: 100 });
  cookie = `fp_customer=${await signCustomerToken({ customerId: f.customerId, merchantId: f.merchantId })}`;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const giveEmail = (email = "karim@exemple.fr") => superDb.update(customers).set({ email }).where(eq(customers.id, f.customerId));
const sent = () => sendEmail.mock.calls as [to: string, subject: string, text: string][];

describe("inscription avec e-mail", () => {
  it("facultatif, rangé en minuscules ; adresse invalide refusée", async () => {
    const body = { slug: f.slug, firstName: "Inès", phone: "06 98 76 54 32", consentMarketing: false };
    const bad = await call(enroll, { method: "POST", headers: { "x-forwarded-for": "198.51.100.30" }, body: { ...body, email: "pas-un-email" } });
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({ error: { code: "INVALID_INPUT", fields: [{ path: "email" }] } });
    const res = await call(enroll, { method: "POST", headers: { "x-forwarded-for": "198.51.100.30" }, body: { ...body, email: "  Ines@Exemple.FR " } });
    expect(res.status).toBe(201);
    const [card] = await superDb.select({ customerId: cards.customerId }).from(cards).where(eq(cards.id, res.body.cardId as string));
    const [customer] = await superDb.select().from(customers).where(eq(customers.id, card?.customerId ?? ""));
    expect(customer?.email).toBe("ines@exemple.fr");
  });
});

describe("e-mails de la carte", () => {
  it("bienvenue : lien qui ouvre la carte partout (jeton de reprise) et lien de désinscription", async () => {
    await giveEmail();
    await outboxHandlers["message.welcome"].run({ cardId: f.cardId }, { merchantId: f.merchantId, eventId: 1 });
    expect(sent()).toHaveLength(1);
    const [to, subject, text] = sent()[0] ?? ["", "", ""];
    expect(to).toBe("karim@exemple.fr");
    expect(subject).toBe("Votre carte de fidélité Comptoir Test");
    const cardUrl = /https:\/\/fidelipass\.test\/c\/[0-9a-f-]+#k=(\S+)/.exec(text);
    expect(cardUrl?.[0]).toContain(`/c/${f.cardId}#k=`);
    expect(await verifyCardResumeToken(decodeURIComponent(cardUrl?.[1] ?? ""))).toEqual({ customerId: f.customerId, merchantId: f.merchantId, cardId: f.cardId });
    expect(text).toMatch(/https:\/\/fidelipass\.test\/desinscription#t=\S+/);
  });

  it("récompense par e-mail ; rien sans adresse, ni pour un client désinscrit", async () => {
    await superDb.update(cards).set({ balance: 10 }).where(eq(cards.id, f.cardId));
    await outboxHandlers["wallet.update"].run({ cardId: f.cardId, reason: "reward" }, { merchantId: f.merchantId, eventId: 2 });
    expect(sent()).toHaveLength(0);
    await giveEmail();
    await outboxHandlers["wallet.update"].run({ cardId: f.cardId, reason: "reward" }, { merchantId: f.merchantId, eventId: 3 });
    expect(sent()).toHaveLength(1);
    expect(sent()[0]?.[1]).toBe("Comptoir Test : Récompense disponible");
    expect(sent()[0]?.[2]).toContain("Coupe offerte");
    await superDb.update(customers).set({ emailOptOutAt: new Date() }).where(eq(customers.id, f.customerId));
    await outboxHandlers["wallet.update"].run({ cardId: f.cardId, reason: "reward" }, { merchantId: f.merchantId, eventId: 4 });
    expect(sent()).toHaveLength(1);
  });

  it("campagne : un e-mail par client qui a une adresse ; un échec d'envoi ne lève rien", async () => {
    await giveEmail();
    const [campaign] = await superDb
      .insert(campaigns)
      .values({ merchantId: f.merchantId, kind: "broadcast", segment: "all", header: "Double tampon", body: "Ce week-end, chaque passage compte double." })
      .returning({ id: campaigns.id });
    await deliverCampaignBatch(f.merchantId, campaign?.id ?? "", [f.cardId], undefined, { sendEmail });
    expect(sent()).toHaveLength(1);
    expect(sent()[0]?.[1]).toBe("Comptoir Test : Double tampon");
    sendEmail.mockRejectedValueOnce(new Error("Brevo en panne"));
    await expect(deliverCampaignBatch(f.merchantId, campaign?.id ?? "", [f.cardId], undefined, { sendEmail })).resolves.toBeDefined();
  });

  it("en production sans clé Brevo, rien ne part", async () => {
    await giveEmail();
    vi.stubEnv("NODE_ENV", "production");
    await outboxHandlers["message.welcome"].run({ cardId: f.cardId }, { merchantId: f.merchantId, eventId: 5 });
    expect(sent()).toHaveLength(0);
  });
});

describe("adresse donnée depuis la carte, désinscription", () => {
  it("donner, voir masquée, retirer", async () => {
    const res = await call(setEmail, { method: "POST", headers: { cookie }, body: { email: "Karim@Exemple.fr" } });
    expect(res.body).toEqual({ email: "k•••@exemple.fr" });
    expect((await call(getCard, { headers: { cookie }, params: { id: f.cardId } })).body).toMatchObject({
      email: { address: "k•••@exemple.fr", optedOut: false },
      emailEnabled: true,
    });
    expect((await call(setEmail, { method: "POST", headers: { cookie }, body: { email: null } })).body).toEqual({ email: null });
    const [customer] = await superDb.select().from(customers).where(eq(customers.id, f.customerId));
    expect(customer?.email).toBeNull();
    expect((await call(setEmail, { method: "POST", body: { email: "a@b.fr" } })).status).toBe(401);
  });

  it("désinscription par le lien ; redonner son adresse annule la désinscription", async () => {
    await giveEmail();
    const token = await signUnsubscribeToken({ customerId: f.customerId, merchantId: f.merchantId });
    expect((await call(unsubscribe, { method: "POST", body: { token: "faux" } })).status).toBe(400);
    const res = await call(unsubscribe, { method: "POST", body: { token } });
    expect(res.body).toEqual({ merchant: "Comptoir Test" });
    expect((await call(getCard, { headers: { cookie }, params: { id: f.cardId } })).body).toMatchObject({ email: { optedOut: true } });
    await call(setEmail, { method: "POST", headers: { cookie }, body: { email: "karim@exemple.fr" } });
    const [customer] = await superDb.select().from(customers).where(eq(customers.id, f.customerId));
    expect(customer?.emailOptOutAt).toBeNull();
  });

  it("suppression des données : l'adresse est effacée", async () => {
    await giveEmail();
    await eraseCustomer(f.merchantId, f.customerId, "system");
    const [customer] = await superDb.select().from(customers).where(eq(customers.id, f.customerId));
    expect(customer).toMatchObject({ email: null, emailOptOutAt: null });
  });
});

describe("code de récupération par e-mail (gratuit)", () => {
  const sendCode = (channel?: "sms") =>
    call(otpSend, { method: "POST", headers: { "x-forwarded-for": "198.51.100.40" }, body: { slug: f.slug, phone: f.phone, ...(channel ? { channel } : {}) } });
  const events = (kind: "email.send" | "sms.send") => superDb.select().from(outboxEvents).where(and(eq(outboxEvents.kind, kind), eq(outboxEvents.merchantId, f.merchantId)));

  it("par e-mail si la carte en a un, code chiffré ; le SMS reste possible à la demande", async () => {
    await giveEmail();
    expect((await sendCode()).body).toEqual({ status: "sent" });
    const [email] = await events("email.send");
    const payload = email?.payload as { to: string; template: string; sealed: string; vars: Record<string, string> };
    expect(payload).toMatchObject({ to: "karim@exemple.fr", template: "otp", vars: { merchant: "Comptoir Test" } });
    expect(JSON.stringify(payload)).not.toMatch(/"code"/); // le code ne figure qu'en chiffré
    const { code } = JSON.parse(unseal(payload.sealed)) as { code: string };
    expect(await events("sms.send")).toHaveLength(0);

    // Le handler déchiffre le code au moment d'envoyer.
    await outboxHandlers["email.send"].run(payload, { merchantId: f.merchantId, eventId: email?.id ?? 0 });
    expect(sent()[0]?.[1]).toBe(`Comptoir Test : votre code ${code}`);

    await sendCode("sms");
    expect(await events("sms.send")).toHaveLength(1);
  });

  it("sans adresse : SMS comme avant", async () => {
    await sendCode();
    expect(await events("sms.send")).toHaveLength(1);
    expect(await events("email.send")).toHaveLength(0);
  });
});
