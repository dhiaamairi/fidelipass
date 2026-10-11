// Sentry et journaux : aucune donnée personnelle (téléphone, email, paramètres SQL) ne sort.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import { toErrorResponse } from "@/lib/api/errors";
import { logError } from "@/lib/log";
import { reportError, scrubEvent } from "@/lib/monitoring";
import { maskPersonalData, safeErrorDetails } from "@/lib/privacy/redact";

const { captured } = vi.hoisted(() => ({ captured: [] as { error: Error; context: { tags: Record<string, unknown> } }[] }));
vi.mock("@sentry/nextjs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@sentry/nextjs")>()),
  captureException: (error: Error, context: { tags: Record<string, unknown> }) => {
    captured.push({ error, context });
    return "id";
  },
}));

afterEach(() => {
  captured.length = 0;
  vi.restoreAllMocks();
});

// Ce que Drizzle lève quand une requête échoue : la requête ET ses paramètres dans le message.
function drizzleQueryError(): Error {
  const cause = Object.assign(new Error('duplicate key value violates unique constraint "customers_merchant_id_phone_e164_key"'), {
    code: "23505",
  });
  return Object.assign(new Error("Failed query: insert into customers values ($1, $2)\nparams: Karim,+33612345678"), {
    query: "insert into customers values ($1, $2)",
    params: ["Karim", "+33612345678"],
    cause,
  });
}

describe("masquage", () => {
  it("téléphones et emails masqués", () => {
    expect(maskPersonalData("appel +33 6 12 34 56 78 / karim@exemple.fr")).toBe("appel [numéro masqué] / [email masqué]");
  });

  it("erreur Drizzle : on garde l'erreur PostgreSQL d'origine, sans requête ni paramètres", () => {
    const details = safeErrorDetails(drizzleQueryError());
    expect(details.pgCode).toBe("23505");
    expect(JSON.stringify(details)).not.toMatch(/Karim|612345678|params/);
  });

  it("logError n'écrit ni les paramètres SQL ni le prénom", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logError("test", drizzleQueryError());
    const line = String(spy.mock.calls[0]?.[0]);
    expect(line).toContain("23505");
    expect(line).not.toMatch(/Karim|612345678/);
  });
});

describe("Sentry", () => {
  it("reportError envoie une erreur nettoyée avec ses étiquettes", () => {
    reportError(drizzleQueryError(), "unhandled_error", { merchantId: "m1" });
    expect(captured).toHaveLength(1);
    expect(captured[0]?.context.tags).toMatchObject({ event: "unhandled_error", merchantId: "m1", pgCode: "23505" });
    expect(JSON.stringify({ message: captured[0]?.error.message, tags: captured[0]?.context.tags })).not.toMatch(/Karim|612345678/);
  });

  it("une erreur 500 est envoyée à Sentry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = toErrorResponse(new Error("panne inattendue"));
    expect(response.status).toBe(500);
    expect(captured).toHaveLength(1);
    expect(captured[0]?.context.tags.event).toBe("unhandled_error");
  });

  it("scrubEvent : ni cookies, ni en-têtes, ni corps, ni paramètres d'URL, ni utilisateur", () => {
    const event = {
      message: "client +33612345678",
      user: { email: "karim@exemple.fr" },
      request: {
        method: "POST",
        url: "https://fidelipass.fr/api/v1/counter/customers?phone=0612345678",
        cookies: { fp_customer: "jeton" },
        headers: { authorization: "Bearer secret" },
        data: { phone: "+33612345678", firstName: "Karim" },
        query_string: "phone=0612345678",
      },
      exception: { values: [{ type: "Error", value: "échec pour karim@exemple.fr" }] },
      breadcrumbs: [{ message: "appel +33612345678", data: { body: "Karim" } }],
    } as unknown as ErrorEvent;
    const cleaned = scrubEvent(event);
    expect(cleaned.request).toEqual({ method: "POST", url: "https://fidelipass.fr/api/v1/counter/customers" });
    expect(cleaned.user).toBeUndefined();
    expect(JSON.stringify(cleaned)).not.toMatch(/Karim|612345678|karim@|secret|jeton/);
  });
});
