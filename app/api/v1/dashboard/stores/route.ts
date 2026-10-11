import { z } from "zod";
import { dashboardHandler, json } from "@/lib/api/handlers";
import { createStore, listStores, updateStore } from "@/lib/dashboard/team";

const fields = {
  address: z.string().trim().max(200).nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  openingHours: z.record(z.string(), z.unknown()).nullable().optional(),
};

export const GET = dashboardHandler(z.object({}), async (ctx) => listStores(ctx.merchantId), { permission: "stores:manage" });

export const POST = dashboardHandler(
  z.object({ name: z.string().trim().min(1).max(80), ...fields }),
  async (ctx, input) => json(await createStore(ctx.merchantId, input), 201),
  { permission: "stores:manage" },
);

export const PATCH = dashboardHandler(
  z.object({ id: z.uuid(), name: z.string().trim().min(1).max(80).optional(), ...fields }),
  async (ctx, input) => updateStore(ctx.merchantId, input),
  { permission: "stores:manage" },
);
