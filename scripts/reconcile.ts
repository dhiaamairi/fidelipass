// Usage : npm run db:reconcile — contrôle des soldes de tous les commerces (code de sortie 1 si écart).
import { closeAdminDb, listMerchantIds } from "@/lib/db/admin";
import { closeAppDb } from "@/lib/db/client";
import { findBalanceDiscrepancies, findGiftCardDiscrepancies } from "@/lib/loyalty/reconcile";

async function main(): Promise<void> {
  const merchantIds = await listMerchantIds();
  let total = 0;
  for (const merchantId of merchantIds) {
    const discrepancies = [...(await findBalanceDiscrepancies(merchantId)), ...(await findGiftCardDiscrepancies(merchantId))];
    for (const d of discrepancies) {
      console.error(JSON.stringify({ level: "error", event: "balance_discrepancy", merchantId, ...d }));
    }
    total += discrepancies.length;
  }
  console.log(`${merchantIds.length} commerce(s) contrôlé(s), ${total} écart(s).`);
  if (total > 0) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeAppDb();
    await closeAdminDb();
  });
