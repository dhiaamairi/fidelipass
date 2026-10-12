import { sql } from "drizzle-orm";
import { appDb, type Db } from "./client";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Ouvre une transaction et pose le contexte du commerçant pour la RLS.
// `set_config(..., true)` ne vaut que pour cette transaction : rien ne fuit vers la requête
// suivante qui réutiliserait la même connexion du pool.
export async function withMerchant<T>(merchantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID.test(merchantId)) throw new Error("withMerchant : merchantId invalide");
  return appDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.merchant_id', ${merchantId}, true)`);
    return fn(tx);
  });
}
