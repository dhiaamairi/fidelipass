import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { functions } from "@/inngest/functions";

// Point d'entrée Inngest (SPEC §6.5) : les appels sont signés (INNGEST_SIGNING_KEY) en production.
export const { GET, POST, PUT } = serve({ client: inngest, functions });
