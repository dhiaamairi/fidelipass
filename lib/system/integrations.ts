// Services extérieurs dont dépendent certaines fonctions des offres : branché ou non sur ce serveur.
// Seule la présence des variables d'environnement est lue, jamais leur valeur. Sans eux, le code
// existe et est testé, mais la fonction ne peut pas marcher en vrai : le tableau de bord le dit.
import { appleWalletConfigured } from "@/lib/wallet/apple";
import { webPushConfigured } from "@/lib/notify/web-push";
import { googleWalletPublished } from "@/lib/wallet/google-http";

export const INTEGRATIONS = ["apple_wallet", "google_wallet", "web_push", "scheduler", "email", "sms", "payments"] as const;
export type Integration = (typeof INTEGRATIONS)[number];

const has = (...names: string[]) => names.every((name) => Boolean(process.env[name]));

export function integrationStatus(): Record<Integration, boolean> {
  return {
    apple_wallet: appleWalletConfigured(),
    // Configuré ET accès en publication accordé par Google (sinon seuls les testeurs ont la carte).
    google_wallet: googleWalletPublished(),
    // Clés VAPID : notifications de la carte web, gratuites, sans Wallet.
    web_push: webPushConfigured(),
    // Inngest : anniversaire, relance des absents, rapport du lundi, contrôle des soldes.
    scheduler: has("INNGEST_EVENT_KEY", "INNGEST_SIGNING_KEY") || process.env.INNGEST_DEV === "1",
    email: has("EMAIL_PROVIDER_API_KEY"),
    sms: has("SMS_PROVIDER_API_KEY"),
    payments: has(
      "STRIPE_SECRET_KEY",
      "STRIPE_WEBHOOK_SECRET",
      "STRIPE_PRICE_ESSENTIAL_MONTH",
      "STRIPE_PRICE_ESSENTIAL_YEAR",
      "STRIPE_PRICE_PRO_MONTH",
      "STRIPE_PRICE_PRO_YEAR",
    ),
  };
}
