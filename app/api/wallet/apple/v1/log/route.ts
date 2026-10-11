import { z } from "zod";
import { logInfo } from "@/lib/log";
import { describeError } from "@/lib/outbox/dispatch";
import { appleRoute, status } from "@/lib/wallet/apple-route";

const body = z.object({ logs: z.array(z.string()).max(50) });

// Erreurs remontées par les iPhone : journalisées tronquées, sans numéro ni email.
export const POST = appleRoute(z.object({}), async (request) => {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return status(400);
  for (const message of parsed.data.logs.slice(0, 20)) {
    logInfo("apple_wallet_log", { message: describeError(message).slice(0, 300) });
  }
  return status(200);
});
