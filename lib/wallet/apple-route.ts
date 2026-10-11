// Enveloppe des routes du web service Apple : Apple n'attend que des codes HTTP (pas notre format
// d'erreur JSON). Identifiants contrôlés avant tout accès à la base.
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { logError } from "@/lib/log";
import { reportError } from "@/lib/monitoring";

export const appleIds = {
  deviceLibraryId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  passTypeId: z.string().regex(/^pass\.[A-Za-z0-9.-]{1,200}$/),
  serial: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  pushToken: z.string().regex(/^[0-9a-fA-F]{32,200}$/),
};

export function status(code: number): Response {
  return new Response(null, { status: code, headers: { "Cache-Control": "no-store" } });
}

export function appleRoute<P extends Record<string, string>>(
  schema: z.ZodType<P>,
  fn: (request: Request, params: P) => Promise<Response>,
): (request: Request, context: { params: Promise<P> }) => Promise<Response> {
  return async (request, context) => {
    try {
      const params = schema.safeParse(await context.params);
      if (!params.success) return status(400);
      return await fn(request, params.data);
    } catch (error) {
      unstable_rethrow(error);
      logError("apple_webservice_error", error);
      reportError(error, "apple_webservice_error");
      return status(500);
    }
  };
}
