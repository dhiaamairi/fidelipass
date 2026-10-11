import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { appDb } from "@/lib/db/client";
import { logError } from "@/lib/log";

export async function GET(): Promise<Response> {
  // cacheComponents est activé : sans connection(), cette route serait figée à la compilation.
  await connection();
  try {
    const rows = await appDb().execute<{ time: Date }>(sql`SELECT now() AS time`);
    return Response.json({ ok: true, time: rows[0]?.time }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logError("health_check_failed", error);
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
