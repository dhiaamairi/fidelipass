// Point d'entrée Next.js au démarrage du serveur : initialise Sentry (si SENTRY_DSN est défini).
import type { Instrumentation } from "next";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initSentry } = await import("@/lib/monitoring");
    initSentry();
  }
}

// Erreurs qui échapperaient aux enveloppes de routes (elles attrapent déjà les nôtres).
export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(...args);
};
