import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError, ERROR_STATUS, toErrorResponse } from "@/lib/api/errors";
import { bearerToken, clientIp } from "@/lib/api/request";
import { validationKey } from "@/lib/i18n/keys";
import messages from "@/messages/fr/errors.json";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("codes d'erreur (SPEC §3)", () => {
  it("chaque code a un message français, et inversement", () => {
    expect(Object.keys(messages).sort()).toEqual(Object.keys(ERROR_STATUS).sort());
  });

  it("répond au format unique avec Retry-After quand il est fourni", async () => {
    const response = toErrorResponse(new ApiError(409, "COOLDOWN_ACTIVE", { retryAfter: 5400 }));
    expect(response.status).toBe(409);
    expect(response.headers.get("Retry-After")).toBe("5400");
    expect(await response.json()).toEqual({
      error: { code: "COOLDOWN_ACTIVE", message: messages.COOLDOWN_ACTIVE, retryAfter: 5400 },
    });
  });

  it("répond dans la langue de la requête, champs fautifs compris", async () => {
    const error = new ApiError(400, "INVALID_INPUT", {
      fields: [
        { path: "phone", message: validationKey("phone") },
        { path: "data", message: validationKey("imageTooHeavy", { max: 512 }) },
      ],
    });
    const de = await toErrorResponse(error, "de").json();
    expect(de.error.message).toBe("Ungültige Daten");
    expect(de.error.fields).toEqual([
      { path: "phone", message: "Ungültige Nummer" },
      { path: "data", message: "Bild zu groß (höchstens 512 KB)" },
    ]);
    const fr = await toErrorResponse(error).json();
    expect(fr.error.fields[0].message).toBe("Numéro invalide");
    expect((await toErrorResponse(new ApiError(409, "COOLDOWN_ACTIVE"), "nl").json()).error.message).toBe("Er is onlangs al een stempel gegeven");
  });

  it("une erreur inattendue devient 500 INTERNAL_ERROR, sans détail renvoyé au client", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = toErrorResponse(new Error("détail interne"));
    const body = await response.json();
    expect(response.status).toBe(500);
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(body)).not.toContain("détail interne");
    expect(log).toHaveBeenCalledOnce();
  });

  it("une erreur Zod devient 400 INVALID_INPUT avec la liste des champs fautifs", async () => {
    const parsed = z.object({ pin: z.string() }).safeParse({ pin: 12 });
    if (parsed.success) throw new Error("la validation aurait dû échouer");
    const body = await toErrorResponse(parsed.error).json();
    expect(body.error.code).toBe("INVALID_INPUT");
    expect(body.error.fields).toEqual([expect.objectContaining({ path: "pin" })]);
  });
});

describe("lecture de la requête", () => {
  it("clientIp prend la première adresse de x-forwarded-for", () => {
    const request = new Request("http://localhost/", { headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" } });
    expect(clientIp(request)).toBe("203.0.113.7");
    expect(clientIp(new Request("http://localhost/"))).toBe("unknown");
  });

  it("bearerToken lit le jeton de l'en-tête Authorization", () => {
    expect(bearerToken("Bearer abc")).toBe("abc");
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
});
