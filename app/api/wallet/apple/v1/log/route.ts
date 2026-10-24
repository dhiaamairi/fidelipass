import { z } from "zod";
import { clientIp } from "@/lib/api/request";
import { consumeRateLimit, rateLimitKeys } from "@/lib/fraud/rateLimit";
import { logInfo } from "@/lib/log";
import { describeError } from "@/lib/outbox/dispatch";
import { appleRoute, status } from "@/lib/wallet/apple-route";

const body = z.object({ logs: z.array(z.string()).max(50) });

// Erreurs remontées par les iPhone : journalisées tronquées, sans numéro ni email. Route sans
// authentification (imposée par Apple) : au-delà de 60 envois par heure et par IP, ignorés en
// silence pour que personne ne remplisse les journaux.
export const POST = appleRoute(z.object({}), async (request) => {
  const quota = await consumeRateLimit({ key: rateLimitKeys.ip("apple-log", clientIp(request)), limit: 60, windowSeconds: 3600 });
  if (!quota.allowed) return status(200);
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return status(400);
  for (const message of parsed.data.logs.slice(0, 20)) {
    logInfo("apple_wallet_log", { message: describeError(message).slice(0, 300) });
  }
  return status(200);
});
