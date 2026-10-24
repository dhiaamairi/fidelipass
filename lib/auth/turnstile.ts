// Vérification Cloudflare Turnstile côté serveur (inscription publique et envoi d'un code de
// récupération, SPEC §6.2).
import { ApiError, validationKey } from "@/lib/api/errors";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Sans TURNSTILE_SECRET_KEY : vérification désactivée hors production (tests, développement local),
// et configuration manquante signalée en production.
export async function verifyTurnstile(token: string | undefined, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (process.env.NODE_ENV === "production") throw new Error("TURNSTILE_SECRET_KEY manquant");
    return true;
  }
  if (!token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip !== "unknown") body.set("remoteip", ip);
  try {
    const response = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(5000) });
    if (!response.ok) return false;
    const result = (await response.json()) as { success?: unknown };
    return result.success === true;
  } catch {
    return false; // Cloudflare injoignable : on refuse plutôt que d'ouvrir la porte aux robots
  }
}

// Contrôle anti-robot refusé : 400 sur le champ turnstileToken (le formulaire affiche un nouveau défi).
export async function assertHuman(token: string | undefined, ip: string): Promise<void> {
  if (await verifyTurnstile(token, ip)) return;
  throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "turnstileToken", message: validationKey("turnstile") }] });
}
