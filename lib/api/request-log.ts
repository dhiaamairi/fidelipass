// Journal structuré par requête (une ligne JSON) : request_id, merchant_id, route, actor,
// duration_ms, status, error_code. Jamais de corps, de paramètres de requête (?phone=…) ni de
// jeton présent dans le chemin : les segments qui ressemblent à un identifiant sont remplacés.
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { ApiError } from "./errors";

export type RequestMeta = {
  requestId: string;
  startedAt: number;
  actor: string; // device:<id> | staff:<id> | customer:<id> | owner:<id> | anonymous
  merchantId: string | null;
  errorCode: string | null;
};

// /api/v1/counter/cards/AbC…22 → /api/v1/counter/cards/:id (jeton de carte, UUID, numéro Apple…)
export function routeTemplate(url: string): string {
  return new URL(url).pathname
    .split("/")
    .map((segment) => (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(segment) || /^[A-Za-z0-9_:-]{16,}$/.test(segment) ? ":id" : segment))
    .join("/");
}

export function errorCodeOf(error: unknown): string {
  if (error instanceof ApiError) return error.code;
  if (error instanceof ZodError) return "INVALID_INPUT";
  return "INTERNAL_ERROR";
}

export function startRequest(request: Request): RequestMeta {
  const given = request.headers.get("x-request-id") ?? request.headers.get("x-vercel-id");
  return {
    requestId: given && /^[A-Za-z0-9:_-]{1,128}$/.test(given) ? given : randomUUID(),
    startedAt: performance.now(),
    actor: "anonymous",
    merchantId: null,
    errorCode: null,
  };
}

// Désactivé pendant les tests (sauf REQUEST_LOG=1) pour ne pas noyer leur sortie.
function enabled(): boolean {
  return process.env.NODE_ENV !== "test" || process.env.REQUEST_LOG === "1";
}

export function finishRequest(meta: RequestMeta, request: Request, response: Response): Response {
  if (enabled()) {
    console.info(
      JSON.stringify({
        level: response.status >= 500 ? "error" : "info",
        event: "request",
        request_id: meta.requestId,
        merchant_id: meta.merchantId,
        method: request.method,
        route: routeTemplate(request.url),
        actor: meta.actor,
        duration_ms: Math.round(performance.now() - meta.startedAt),
        status: response.status,
        error_code: meta.errorCode,
        time: new Date().toISOString(),
      }),
    );
  }
  try {
    response.headers.set("x-request-id", meta.requestId);
  } catch {
    // en-têtes figés (redirection) : rien à faire
  }
  return response;
}

type Context = { params: Promise<Record<string, string | string[] | undefined>> };

export function instrumented(
  run: (request: Request, context: Context, meta: RequestMeta) => Promise<Response>,
): (request: Request, context: Context) => Promise<Response> {
  return async (request, context) => {
    const meta = startRequest(request);
    return finishRequest(meta, request, await run(request, context, meta));
  };
}
