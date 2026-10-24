// Tâches planifiées (SPEC §11) : relance 30 jours, campagnes, rapport du lundi, contrôle des soldes,
// purge technique, anonymisation des inactifs, configuration Inngest.
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { functions } from "@/inngest/functions";
import { purgeTechnical } from "@/lib/db/admin";
import {
  campaignDeliveries,
  campaigns,
  cards,
  customers,
  subscriptions,
  notificationQuota,
  otpCodes,
  outboxEvents,
  rateLimits,
  transactions,
  walletRegistrations,
} from "@/lib/db/schema";
import { anonymizeInactiveCustomers, reconcileMerchant } from "@/lib/jobs/maintenance";
import { formatTrend, sendWeeklyReport } from "@/lib/jobs/weekly-report";
import { parisToday, runBirthdayForMerchant } from "@/lib/jobs/birthday";
import { runWinbackForMerchant } from "@/lib/jobs/winback";
import { dispatchOutbox } from "@/lib/outbox/dispatch";
import type { GoogleWalletRequest } from "@/lib/wallet/google-http";
import { googleObjectId } from "@/lib/wallet/google";
import { superDb, setupTestDatabase } from "../helpers/db";
import { createLoyaltyFixture, type LoyaltyFixture } from "../helpers/loyalty";

const { apnsCalls, googleRequests, sentry } = vi.hoisted(() => ({
  apnsCalls: [] as string[][],
  googleRequests: [] as GoogleWalletRequest[],
  sentry: { messages: [] as { message: string; tags: Record<string, unknown>; extra: Record<string, unknown> }[] },
}));
vi.mock("@/lib/wallet/apns", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/wallet/apns")>()),
  createApnsTransport: () => async (tokens: string[]) => {
    apnsCalls.push(tokens);
    return tokens.map((pushToken) => ({ pushToken, status: 200 }));
  },
}));
vi.mock("@/lib/wallet/google-http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/wallet/google-http")>()),
  createGoogleWalletHttp: () => async (request: GoogleWalletRequest) => {
    googleRequests.push(request);
    return { status: 200, data: {} };
  },
}));
vi.mock("@/lib/monitoring", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/monitoring")>()),
  reportMessage: (message: string, tags: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => {
    sentry.messages.push({ message, tags, extra });
  },
}));

setupTestDatabase();

let f: LoyaltyFixture;

beforeEach(async () => {
  apnsCalls.length = 0;
  googleRequests.length = 0;
  sentry.messages.length = 0;
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  f = await createLoyaltyFixture({ balance: 4 });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const setCustomer = (values: { consent?: boolean; lastVisitDaysAgo?: number | null }) =>
  superDb
    .update(customers)
    .set({
      ...(values.consent === undefined ? {} : { consentMarketingAt: values.consent ? new Date() : null }),
      ...(values.lastVisitDaysAgo === undefined
        ? {}
        : { lastVisitAt: values.lastVisitDaysAgo === null ? null : sql`now() - make_interval(days => ${values.lastVisitDaysAgo})` }),
    })
    .where(eq(customers.id, f.customerId));

describe("anniversaire", () => {
  const today = { month: 3, day: 14, leapYear: true };
  const setBirthday = (date: string | null, consent = true) =>
    superDb.update(customers).set({ birthday: date, consentMarketingAt: consent ? new Date() : null }).where(eq(customers.id, f.customerId));

  it("le jour J : message d'anniversaire, une seule fois par an", async () => {
    await setBirthday("2000-03-14");
    const result = await runBirthdayForMerchant(f.merchantId, today);
    expect(result.cards).toBe(1);
    const [campaign] = await superDb.select().from(campaigns);
    expect(campaign).toMatchObject({ kind: "birthday", segment: "birthday", recipients: 1, header: "Joyeux anniversaire !" });
    const [batch] = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "campaign.batch"));
    expect(batch?.payload).toEqual({ campaignId: campaign?.id, cardIds: [f.cardId] });
    expect((await runBirthdayForMerchant(f.merchantId, today)).cards).toBe(0); // relancée le même jour : rien
  });

  it("autre jour, sans accord pour les offres ou sans anniversaire : rien", async () => {
    await setBirthday("2000-03-15");
    expect((await runBirthdayForMerchant(f.merchantId, today)).cards).toBe(0);
    await setBirthday("2000-03-14", false);
    expect((await runBirthdayForMerchant(f.merchantId, today)).cards).toBe(0);
    await setBirthday(null);
    expect((await runBirthdayForMerchant(f.merchantId, today)).cards).toBe(0);
  });

  it("né un 29 février : fêté le 28 les années non bissextiles", async () => {
    await setBirthday("2000-02-29");
    expect((await runBirthdayForMerchant(f.merchantId, { month: 2, day: 28, leapYear: true })).cards).toBe(0);
    expect((await runBirthdayForMerchant(f.merchantId, { month: 2, day: 28, leapYear: false })).cards).toBe(1);
  });

  it("date du jour à Paris, même tard le soir en UTC", () => {
    expect(parisToday(new Date("2026-03-13T23:30:00Z"))).toEqual({ month: 3, day: 14, leapYear: false });
    expect(parisToday(new Date("2028-02-29T10:00:00Z"))).toEqual({ month: 2, day: 29, leapYear: true });
  });

  it("abonnement suspendu ou résilié : ni anniversaire ni relance (CLAUDE.md règle 8)", async () => {
    await setBirthday("2000-03-14");
    await setCustomer({ lastVisitDaysAgo: 35 });
    await superDb.insert(subscriptions).values({ merchantId: f.merchantId, plan: "pro", status: "canceled" });
    expect((await runBirthdayForMerchant(f.merchantId, today)).cards).toBe(0);
    expect((await runWinbackForMerchant(f.merchantId)).cards).toBe(0);
    expect(await superDb.select().from(campaigns)).toHaveLength(0);
  });
});

describe("relance à 30 jours", () => {
  it("client consentant absent depuis 30 jours : campagne, livraison enregistrée, lot dans l'outbox", async () => {
    await setCustomer({ consent: true, lastVisitDaysAgo: 35 });
    const result = await runWinbackForMerchant(f.merchantId);
    expect(result.cards).toBe(1);
    const [campaign] = await superDb.select().from(campaigns);
    expect(campaign).toMatchObject({ kind: "winback", recipients: 1, header: "Vous nous manquez !" });
    expect(await superDb.select().from(campaignDeliveries)).toHaveLength(1);
    const [batch] = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "campaign.batch"));
    expect(batch?.payload).toEqual({ campaignId: campaign?.id, cardIds: [f.cardId] });
  });

  it("une seule relance par absence : rien le lendemain ; de nouveau éligible après une nouvelle visite", async () => {
    await setCustomer({ consent: true, lastVisitDaysAgo: 35 });
    await runWinbackForMerchant(f.merchantId);
    expect((await runWinbackForMerchant(f.merchantId)).cards).toBe(0);
    // La relance date d'il y a 40 jours ; le client est revenu il y a 31 jours puis a disparu.
    await superDb.update(campaignDeliveries).set({ sentAt: sql`now() - interval '40 days'` });
    await setCustomer({ lastVisitDaysAgo: 31 });
    expect((await runWinbackForMerchant(f.merchantId)).cards).toBe(1);
  });

  it("pas de consentement, visite récente ou client supprimé : pas de relance", async () => {
    await setCustomer({ consent: false, lastVisitDaysAgo: 35 });
    expect((await runWinbackForMerchant(f.merchantId)).cards).toBe(0);
    await setCustomer({ consent: true, lastVisitDaysAgo: 10 });
    expect((await runWinbackForMerchant(f.merchantId)).cards).toBe(0);
    await setCustomer({ lastVisitDaysAgo: 35 });
    await superDb.update(customers).set({ deletedAt: new Date() }).where(eq(customers.id, f.customerId));
    expect((await runWinbackForMerchant(f.merchantId)).cards).toBe(0);
  });

  it("le lot est envoyé : message personnalisé au dos de la carte Apple, signal APNs, message Google notifié", async () => {
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "3388000000012345678");
    vi.stubEnv("GOOGLE_SA_EMAIL", "wallet@test.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_SA_PRIVATE_KEY", "inutilisée-car-http-simulé");
    vi.stubEnv("APPLE_PASS_CERT", "certificat-simulé");
    await superDb.update(cards).set({ googleObjectId: googleObjectId(f.cardId) }).where(eq(cards.id, f.cardId));
    await superDb.insert(walletRegistrations).values({ deviceLibraryId: "iphone", cardId: f.cardId, merchantId: f.merchantId, pushToken: "a".repeat(64) });
    await setCustomer({ consent: true, lastVisitDaysAgo: 35 });
    await runWinbackForMerchant(f.merchantId);
    expect(await dispatchOutbox()).toMatchObject({ done: 1 });

    const [card] = await superDb.select().from(cards).where(eq(cards.id, f.cardId));
    expect(card?.lastMessage).toBe("Revenez chez Comptoir Test : votre carte vous attend (4 / 10).");
    expect(apnsCalls).toEqual([["a".repeat(64)]]);
    const message = googleRequests.find((r) => r.path.endsWith("/addMessage"))?.body as { message: { messageType: string } };
    expect(message.message.messageType).toBe("TEXT_AND_NOTIFY");
    expect((await superDb.select().from(campaigns))[0]?.sentAt).not.toBeNull();
  });

  it("quota Google épuisé : la carte attend le lendemain (récompenses prioritaires)", async () => {
    vi.stubEnv("GOOGLE_WALLET_ISSUER_ID", "3388000000012345678");
    vi.stubEnv("GOOGLE_SA_EMAIL", "wallet@test.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_SA_PRIVATE_KEY", "inutilisée-car-http-simulé");
    await superDb.update(cards).set({ googleObjectId: googleObjectId(f.cardId) }).where(eq(cards.id, f.cardId));
    await superDb.insert(notificationQuota).values([1, 2, 3].map(() => ({ cardId: f.cardId, merchantId: f.merchantId })));
    await setCustomer({ consent: true, lastVisitDaysAgo: 35 });
    await runWinbackForMerchant(f.merchantId);
    await dispatchOutbox();
    expect(googleRequests.filter((r) => r.path.endsWith("/addMessage"))).toHaveLength(0);
    const pending = await superDb.select().from(outboxEvents).where(eq(outboxEvents.status, "pending"));
    expect(pending).toHaveLength(1);
    const hours = ((pending[0]?.nextRunAt.getTime() ?? 0) - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
  });
});

describe("rapport du lundi", () => {
  it("visites de la semaine écoulée comparées à la précédente, envoyé au patron par l'outbox", async () => {
    const lastWeek = sql`(date_trunc('week', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris') - interval '6 days'`;
    const weekBefore = sql`(date_trunc('week', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris') - interval '13 days'`;
    const insertEarns = (count: number, at: ReturnType<typeof sql>) =>
      superDb.insert(transactions).values(
        Array.from({ length: count }, () => ({
          merchantId: f.merchantId,
          cardId: f.cardId,
          type: "earn" as const,
          delta: 1,
          method: "scan" as const,
          idempotencyKey: randomUUID(),
          createdAt: at,
        })),
      );
    await insertEarns(6, lastWeek);
    await insertEarns(4, weekBefore);
    await superDb.update(customers).set({ createdAt: lastWeek }).where(eq(customers.id, f.customerId));

    const report = await sendWeeklyReport(f.merchantId);
    expect(report).toMatchObject({ visits: 6, visitsPrevious: 4, newCustomers: 1 });
    const [email] = await superDb.select().from(outboxEvents).where(eq(outboxEvents.kind, "email.send"));
    expect(email?.payload).toMatchObject({
      template: "weekly_report",
      vars: { merchant: "Comptoir Test", visits: "6", visitsPrevious: "4", trend: "+50 %", newCustomers: "1" },
      locale: "fr", // langue du commerce
    });
  });

  it("formatTrend", () => {
    expect(formatTrend(6, 4)).toBe("+50 %");
    expect(formatTrend(3, 4)).toBe("-25 %");
    expect(formatTrend(4, 4)).toBe("stable");
    expect(formatTrend(5, 0)).toBe("en hausse");
    expect(formatTrend(6, 4, "en")).toBe("+50%");
    expect(formatTrend(5, 0, "de")).toBe("steigend");
  });
});

describe("contrôle des soldes et entretien", () => {
  it("écart de solde : signalé à Sentry (identifiants et nombres seulement), jamais corrigé", async () => {
    expect(await reconcileMerchant(f.merchantId)).toBe(0);
    expect(sentry.messages).toEqual([]);
    await superDb.update(cards).set({ balance: 99 }).where(eq(cards.id, f.cardId));
    expect(await reconcileMerchant(f.merchantId)).toBe(1);
    expect(sentry.messages).toEqual([
      { message: "Écart de solde détecté", tags: { event: "balance_discrepancy", merchantId: f.merchantId, cardId: f.cardId }, extra: { balance: 99, computed: 4 } },
    ]);
    expect(JSON.stringify(sentry.messages)).not.toMatch(/Karim|612345678/);
    expect((await superDb.select().from(cards).where(eq(cards.id, f.cardId)))[0]?.balance).toBe(99);
  });

  it("purge technique : vieux éléments supprimés, récents conservés", async () => {
    await superDb.insert(outboxEvents).values([
      { merchantId: f.merchantId, kind: "wallet.update", payload: {}, status: "done", doneAt: sql`now() - interval '31 days'` },
      { merchantId: f.merchantId, kind: "wallet.update", payload: {}, status: "done", doneAt: sql`now() - interval '1 day'` },
      { merchantId: f.merchantId, kind: "wallet.update", payload: {}, status: "failed" },
    ]);
    await superDb.insert(otpCodes).values([
      { merchantId: f.merchantId, phoneE164: f.phone, codeHash: "a", expiresAt: sql`now() - interval '2 days'` },
      { merchantId: f.merchantId, phoneE164: f.phone, codeHash: "b", expiresAt: sql`now() + interval '5 minutes'` },
    ]);
    await superDb.insert(rateLimits).values([
      { key: "x", windowStart: sql`now() - interval '2 days'`, count: 1 },
      { key: "y", windowStart: sql`now()`, count: 1 },
    ]);
    expect(await purgeTechnical()).toMatchObject({ outbox: 1, otpCodes: 1, rateLimits: 1 });
    expect(await superDb.select().from(outboxEvents)).toHaveLength(2);
    expect(await superDb.select().from(otpCodes)).toHaveLength(1);
    expect(await superDb.select().from(rateLimits)).toHaveLength(1);
  });

  it("clients sans visite depuis 3 ans : anonymisés, les autres non", async () => {
    await setCustomer({ lastVisitDaysAgo: 3 * 365 + 5 });
    await createLoyaltyFixture(); // un autre commerce, client récent : non concerné
    expect(await anonymizeInactiveCustomers(f.merchantId)).toBe(1);
    const [customer] = await superDb.select().from(customers).where(eq(customers.id, f.customerId));
    expect(customer?.firstName).toBe("Client supprimé");
    expect(await anonymizeInactiveCustomers(f.merchantId)).toBe(0);
  });
});

describe("configuration Inngest", () => {
  it("6 fonctions planifiées, fuseau Europe/Paris, horaires de SPEC §11", () => {
    const schedules = Object.fromEntries(
      functions.map((fn) => [fn.opts.id, (fn.opts.triggers as { cron: string }[] | undefined)?.[0]?.cron]),
    );
    expect(schedules).toEqual({
      "winback-30d": "TZ=Europe/Paris 0 10 * * *",
      birthday: "TZ=Europe/Paris 0 9 * * *",
      "weekly-report": "TZ=Europe/Paris 0 8 * * 1",
      "balance-reconcile": "TZ=Europe/Paris 0 3 * * *",
      "purge-technical": "TZ=Europe/Paris 0 4 * * *",
      "anonymize-inactive": "TZ=Europe/Paris 0 5 1 * *",
    });
  });
});
