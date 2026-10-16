// Appels à l'API depuis le navigateur. Le serveur renvoie toujours des erreurs au format
// { error: { code, message, … } } avec un message dans la langue de la page : on l'affiche tel quel.
import { clientTranslator } from "@/lib/i18n/client";
import type { Translator } from "@/lib/i18n/translator";

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: { retryAfter?: number; attemptsLeft?: number; fields?: { path: string; message: string }[] } = {},
  ) {
    super(message);
    this.name = "ApiClientError";
  }

  // Message du champ fautif s'il y en a un, sinon le message général.
  fieldMessage(path: string): string | undefined {
    return this.details.fields?.find((f) => f.path === path)?.message;
  }
}

type ErrorBody = { error?: { code?: string; message?: string; retryAfter?: number; attemptsLeft?: number; fields?: { path: string; message: string }[] } };

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers: {
        ...(options.body !== undefined ? { "content-type": "application/json" } : {}),
        ...options.headers,
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiClientError(0, "NETWORK", clientTranslator("common")("api.network"));
  }
  const text = await response.text();
  const data: unknown = text ? safeJson(text) : null;
  if (!response.ok) {
    const error = (data as ErrorBody | null)?.error;
    throw new ApiClientError(response.status, error?.code ?? "UNKNOWN", error?.message ?? clientTranslator("common")("api.unexpected"), {
      retryAfter: error?.retryAfter,
      attemptsLeft: error?.attemptsLeft,
      fields: error?.fields,
    });
  }
  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// « 5400 » secondes → « 1 h 30 » ; pour les messages « réessayez dans … ».
export function formatDelay(seconds: number, t: Translator<"common"> = clientTranslator("common")): string {
  if (seconds < 60) return t("delay.seconds", { n: seconds });
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return t("delay.minutes", { n: minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? t("delay.hours", { h: hours }) : t("delay.hoursMinutes", { h: hours, m: String(rest).padStart(2, "0") });
}

// Appelé après une requête (navigateur seulement) : messages de la langue de la page.
export function errorText(error: unknown): string {
  const t = clientTranslator("common");
  if (error instanceof ApiClientError) {
    return error.details.retryAfter ? t("api.retryIn", { message: error.message, delay: formatDelay(error.details.retryAfter, t) }) : error.message;
  }
  return t("api.unexpected");
}
