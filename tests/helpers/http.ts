// Appelle une route Next.js directement (sans serveur) avec une vraie Request.
import { randomUUID } from "node:crypto";
import type { RouteHandler } from "@/lib/api/handlers";

export type CallOptions = {
  method?: string;
  path?: string;
  headers?: Record<string, string>;
  body?: unknown;
  params?: Record<string, string>;
};

export type ApiResponse = { status: number; headers: Headers; body: Record<string, unknown> };

export async function call(handler: RouteHandler, options: CallOptions = {}): Promise<ApiResponse> {
  const headers = new Headers(options.headers);
  let body: string | undefined;
  if (options.body !== undefined) {
    body = typeof options.body === "string" ? options.body : JSON.stringify(options.body);
    headers.set("content-type", "application/json");
  }
  const request = new Request(`http://localhost${options.path ?? "/"}`, {
    method: options.method ?? "GET",
    headers,
    body,
  });
  const response = await handler(request, { params: Promise.resolve(options.params ?? {}) });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : {} };
}

export function counterHeaders(
  deviceToken: string,
  options: { session?: string; idempotencyKey?: string | false } = {},
): Record<string, string> {
  const headers: Record<string, string> = { authorization: `Bearer ${deviceToken}` };
  if (options.session) headers["x-staff-session"] = options.session;
  if (options.idempotencyKey !== false) headers["idempotency-key"] = options.idempotencyKey ?? randomUUID();
  return headers;
}
