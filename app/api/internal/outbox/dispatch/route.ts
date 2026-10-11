import { createHash, timingSafeEqual } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { ApiError, toErrorResponse } from "@/lib/api/errors";
import { json } from "@/lib/api/handlers";
import { bearerToken } from "@/lib/api/request";
import { dispatchOutbox } from "@/lib/outbox/dispatch";

function sameSecret(received: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(received), digest(expected));
}

// Filet de sécurité de l'outbox (SPEC §7.2) : traite jusqu'à 50 événements dus.
async function handle(request: Request): Promise<Response> {
  try {
    const expected = process.env.CRON_SECRET;
    const received = bearerToken(request.headers.get("authorization"));
    if (!expected || expected.length < 16 || !received || !sameSecret(received, expected)) {
      throw new ApiError(401, "UNAUTHENTICATED");
    }
    return json(await dispatchOutbox(50));
  } catch (error) {
    unstable_rethrow(error);
    return toErrorResponse(error);
  }
}

// Vercel Cron appelle la route en GET avec « Authorization: Bearer <CRON_SECRET> ».
export const GET = handle;
export const POST = handle;
