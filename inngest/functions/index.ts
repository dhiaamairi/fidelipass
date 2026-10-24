// Tâches planifiées (SPEC §11), fuseau Europe/Paris. Chaque commerce est traité dans sa propre
// étape (step.run) : un échec n'oblige à rejouer que ce commerce. Tout envoi passe par l'outbox.
import { purgeTechnical, listMerchantIds } from "@/lib/db/admin";
import { runBirthdayForMerchant } from "@/lib/jobs/birthday";
import { runWinbackForMerchant } from "@/lib/jobs/winback";
import { sendWeeklyReport } from "@/lib/jobs/weekly-report";
import { anonymizeInactiveCustomers, reconcileMerchant } from "@/lib/jobs/maintenance";
import { inngest } from "../client";

export const winback30d = inngest.createFunction(
  { id: "winback-30d", triggers: [{ cron: "TZ=Europe/Paris 0 10 * * *" }] },
  async ({ step }) => {
    const merchantIds = await step.run("liste-des-commerces", () => listMerchantIds());
    let cards = 0;
    for (const merchantId of merchantIds) {
      cards += (await step.run(`commerce-${merchantId}`, () => runWinbackForMerchant(merchantId))).cards;
    }
    return { merchants: merchantIds.length, cards };
  },
);

export const birthday = inngest.createFunction(
  { id: "birthday", triggers: [{ cron: "TZ=Europe/Paris 0 9 * * *" }] },
  async ({ step }) => {
    const merchantIds = await step.run("liste-des-commerces", () => listMerchantIds());
    let cards = 0;
    for (const merchantId of merchantIds) {
      cards += (await step.run(`commerce-${merchantId}`, () => runBirthdayForMerchant(merchantId))).cards;
    }
    return { merchants: merchantIds.length, cards };
  },
);

export const weeklyReport = inngest.createFunction(
  { id: "weekly-report", triggers: [{ cron: "TZ=Europe/Paris 0 8 * * 1" }] },
  async ({ step }) => {
    const merchantIds = await step.run("liste-des-commerces", () => listMerchantIds());
    for (const merchantId of merchantIds) {
      await step.run(`commerce-${merchantId}`, async () => {
        await sendWeeklyReport(merchantId);
      });
    }
    return { merchants: merchantIds.length };
  },
);

export const balanceReconcile = inngest.createFunction(
  { id: "balance-reconcile", triggers: [{ cron: "TZ=Europe/Paris 0 3 * * *" }] },
  async ({ step }) => {
    const merchantIds = await step.run("liste-des-commerces", () => listMerchantIds());
    let discrepancies = 0;
    for (const merchantId of merchantIds) {
      discrepancies += await step.run(`commerce-${merchantId}`, () => reconcileMerchant(merchantId));
    }
    return { merchants: merchantIds.length, discrepancies };
  },
);

export const purgeTechnicalData = inngest.createFunction(
  { id: "purge-technical", triggers: [{ cron: "TZ=Europe/Paris 0 4 * * *" }] },
  async ({ step }) => step.run("purge", () => purgeTechnical()),
);

export const anonymizeInactive = inngest.createFunction(
  { id: "anonymize-inactive", triggers: [{ cron: "TZ=Europe/Paris 0 5 1 * *" }] },
  async ({ step }) => {
    const merchantIds = await step.run("liste-des-commerces", () => listMerchantIds());
    let erased = 0;
    for (const merchantId of merchantIds) {
      erased += await step.run(`commerce-${merchantId}`, () => anonymizeInactiveCustomers(merchantId));
    }
    return { merchants: merchantIds.length, erased };
  },
);

export const functions = [winback30d, birthday, weeklyReport, balanceReconcile, purgeTechnicalData, anonymizeInactive];
