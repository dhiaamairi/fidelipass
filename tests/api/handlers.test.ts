// Enveloppes de routes (SPEC §2) testées avec des services factices.
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { counterHandler, dashboardHandler, publicHandler } from "@/lib/api/handlers";
import { POST as login } from "@/app/api/v1/counter/staff-session/route";
import { createCounterFixture, type CounterFixture } from "../helpers/counter";
import { setupTestDatabase } from "../helpers/db";
import { call, counterHeaders } from "../helpers/http";

setupTestDatabase();

let f: CounterFixture;
let session: string;

beforeEach(async () => {
  f = await createCounterFixture();
  const res = await call(login, {
    method: "POST",
    headers: counterHeaders(f.deviceToken, { idempotencyKey: false }),
    body: { pin: f.staff.employee.pin },
  });
  session = String(res.body.sessionToken);
});

const echo = counterHandler(z.object({ id: z.string().optional(), n: z.coerce.number().optional() }), async (ctx, input) => ({
  merchantId: ctx.merchantId,
  storeId: ctx.storeId,
  staffId: ctx.staff.id,
  idempotencyKey: ctx.idempotencyKey,
  input,
}));

describe("counterHandler", () => {
  it("une écriture sans Idempotency-Key, ou avec une clé qui n'est pas un UUID, est refusée", async () => {
    for (const idempotencyKey of [false, "pas-un-uuid"] as const) {
      const res = await call(echo, { method: "POST", headers: counterHeaders(f.deviceToken, { session, idempotencyKey }) });
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ error: { code: "IDEMPOTENCY_KEY_REQUIRED" } });
    }
  });

  it("transmet le contexte déduit du jeton : commerce, boutique, employé, clé d'idempotence", async () => {
    const key = randomUUID();
    const res = await call(echo, { method: "POST", headers: counterHeaders(f.deviceToken, { session, idempotencyKey: key }) });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      merchantId: f.merchantId,
      storeId: f.storeId,
      staffId: f.staff.employee.id,
      idempotencyKey: key,
    });
  });

  it("une lecture n'exige pas de clé d'idempotence", async () => {
    const res = await call(echo, { headers: counterHeaders(f.deviceToken, { session, idempotencyKey: false }) });
    expect(res.status).toBe(200);
    expect(res.body.idempotencyKey).toBeNull();
  });

  it("un merchant_id envoyé dans la requête est ignoré (CLAUDE.md règle 4)", async () => {
    const res = await call(echo, {
      method: "POST",
      headers: counterHeaders(f.deviceToken, { session }),
      body: { merchantId: randomUUID(), merchant_id: randomUUID() },
    });
    expect(res.body.merchantId).toBe(f.merchantId);
    expect(res.body.input).toEqual({});
  });

  it("les paramètres d'URL priment sur la requête et le corps", async () => {
    const res = await call(echo, {
      method: "POST",
      path: "/?id=depuis-la-requete&n=3",
      headers: counterHeaders(f.deviceToken, { session }),
      body: { id: "depuis-le-corps" },
      params: { id: "depuis-l-url" },
    });
    expect(res.body.input).toEqual({ id: "depuis-l-url", n: 3 });
  });

  it("un corps qui n'est pas du JSON valide donne INVALID_INPUT", async () => {
    const res = await call(echo, { method: "POST", headers: counterHeaders(f.deviceToken, { session }), body: "{pas du json" });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: "INVALID_INPUT" } });
  });

  it("une exception du service devient 500 INTERNAL_ERROR, sans fuite de détail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = counterHandler(z.object({}), async () => {
      throw new Error("secret interne");
    });
    const res = await call(failing, { headers: counterHeaders(f.deviceToken, { session }) });
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ error: { code: "INTERNAL_ERROR" } });
    expect(JSON.stringify(res.body)).not.toContain("secret interne");
    vi.restoreAllMocks();
  });
});

describe("squelettes publicHandler et dashboardHandler", () => {
  it("publicHandler : route qui exige le cookie client → 401 tant que l'étape 5 n'est pas faite", async () => {
    const route = publicHandler(z.object({}), async () => ({ ok: true }), { requireCustomer: true });
    expect((await call(route)).body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
  });

  it("publicHandler : route ouverte, entrée validée", async () => {
    const route = publicHandler(z.object({ slug: z.string() }), async (ctx, input) => ({ ip: ctx.ip, slug: input.slug }));
    const res = await call(route, { params: { slug: "barbier-demo" }, headers: { "x-forwarded-for": "192.0.2.4" } });
    expect(res.body).toEqual({ ip: "192.0.2.4", slug: "barbier-demo" });
  });

  it("les signaux internes de Next.js (notFound, pré-calcul…) sont relancés, pas convertis en 500", async () => {
    const route = publicHandler(z.object({}), async () => notFound());
    await expect(call(route)).rejects.toThrow();
  });

  it("dashboardHandler : 401 tant que la session Supabase n'est pas branchée (étape 8)", async () => {
    const route = dashboardHandler(z.object({}), async () => ({ ok: true }), { permission: "customers:read" });
    const res = await call(route);
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
  });
});
