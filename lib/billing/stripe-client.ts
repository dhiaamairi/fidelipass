// Client Stripe unique, isolé ici pour être remplacé dans les tests (aucun appel réseau).
import Stripe from "stripe";
import { requireEnv } from "@/lib/db/client";

let client: Stripe | undefined;

export function stripeClient(): Stripe {
  client ??= new Stripe(requireEnv("STRIPE_SECRET_KEY"));
  return client;
}
