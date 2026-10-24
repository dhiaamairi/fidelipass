import { ZodError } from "zod";
import { translator } from "@/lib/i18n/catalog";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { parseValidationKey } from "@/lib/i18n/keys";
import { logError } from "@/lib/log";
import { reportError } from "@/lib/monitoring";

// Codes de SPEC §3 et statut HTTP attendu pour chacun.
export const ERROR_STATUS = {
  INVALID_INPUT: 400,
  IDEMPOTENCY_KEY_REQUIRED: 400,
  AMOUNT_REQUIRED: 400,
  AMOUNT_TOO_LOW: 400,
  UNAUTHENTICATED: 401,
  ACCOUNT_SETUP_REQUIRED: 401,
  DEVICE_UNKNOWN: 401,
  DEVICE_REVOKED: 401,
  STAFF_SESSION_EXPIRED: 401,
  INVALID_PIN: 401,
  DEVICE_LOCKED: 423,
  SUBSCRIPTION_INACTIVE: 402,
  TRIAL_EXPIRED: 402,
  SUBSCRIPTION_ACTIVE: 409,
  OFFER_NOT_AVAILABLE: 409,
  OFFER_ALREADY_USED: 409,
  ACCOUNT_SUSPENDED: 403,
  EVENT_NOT_FOUND: 404,
  GIFT_CARD_NOT_FOUND: 404,
  GIFT_CARDS_DISABLED: 409,
  GIFT_CARD_EXPIRED: 409,
  GIFT_CARD_CANCELED: 409,
  GIFT_CARD_BALANCE_TOO_LOW: 409,
  GIFT_CARD_IN_USE: 409,
  FORBIDDEN: 403,
  PIN_ALREADY_USED: 409,
  MERCHANT_NOT_FOUND: 404,
  CARD_NOT_FOUND: 404,
  CUSTOMER_NOT_FOUND: 404,
  MEDIA_NOT_FOUND: 404,
  COOLDOWN_ACTIVE: 409,
  DAILY_LIMIT_REACHED: 409,
  REWARD_NOT_AVAILABLE: 409,
  TRANSACTION_NOT_FOUND: 404,
  ALREADY_VOIDED: 409,
  VOID_WINDOW_EXPIRED: 409,
  PAIRING_CODE_INVALID: 400,
  OTP_INVALID: 400,
  OTP_EXPIRED: 400,
  RATE_LIMITED: 429,
  WALLET_UNAVAILABLE: 503,
  PUSH_UNAVAILABLE: 503,
  BILLING_UNAVAILABLE: 503,
  CAMPAIGN_QUOTA_REACHED: 409,
  CAMPAIGN_NO_RECIPIENTS: 409,
  PLAN_UPGRADE_REQUIRED: 403,
  PLAN_LIMIT_REACHED: 403,
  QR_INVALID: 400,
  QR_ALREADY_USED: 409,
  NFC_TAG_INVALID: 400,
  CHECKIN_TOO_SOON: 409,
  REQUEST_NOT_FOUND: 404,
  REQUEST_NOT_PENDING: 409,
  REQUEST_EXPIRED: 409,
  INTERNAL_ERROR: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export type ApiErrorExtra = {
  retryAfter?: number; // secondes
  attemptsLeft?: number;
  fields?: { path: string; message: string }[];
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly extra: ApiErrorExtra = {},
  ) {
    super(code);
    this.name = "ApiError";
  }
}

// Message d'un champ refusé : validationKey("…"), traduit dans la langue de la requête au moment de répondre.
export { validationKey } from "@/lib/i18n/keys";

export function invalidInput(error: ZodError): ApiError {
  return new ApiError(400, "INVALID_INPUT", {
    fields: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
  });
}

// Format unique : { "error": { "code", "message", ...extra } }. Jamais de détail interne au client.
export function toErrorResponse(error: unknown, locale: Locale = DEFAULT_LOCALE): Response {
  const apiError =
    error instanceof ApiError
      ? error
      : error instanceof ZodError
        ? invalidInput(error)
        : new ApiError(500, "INTERNAL_ERROR");
  if (apiError.code === "INTERNAL_ERROR") {
    logError("unhandled_error", error);
    reportError(error, "unhandled_error");
  }

  const t = translator(locale, "errors");
  const v = translator(locale, "validation");
  const fields = apiError.extra.fields?.map((field) => {
    const parsed = parseValidationKey(field.message);
    return { ...field, message: parsed ? (v.dynamic(parsed.key, parsed.vars) ?? field.message) : field.message };
  });
  const headers = new Headers();
  if (apiError.extra.retryAfter !== undefined) headers.set("Retry-After", String(apiError.extra.retryAfter));
  return Response.json(
    { error: { code: apiError.code, message: t(apiError.code), ...apiError.extra, ...(fields ? { fields } : {}) } },
    { status: apiError.status, headers },
  );
}
