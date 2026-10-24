import { z } from "zod";
import { adminHandler } from "@/lib/api/handlers";
import { getPlatformOverview } from "@/lib/admin/platform";

// Vue d'ensemble de la plateforme : commerces (chiffres seulement), totaux, services, outbox.
export const GET = adminHandler(z.object({}), async () => getPlatformOverview());
