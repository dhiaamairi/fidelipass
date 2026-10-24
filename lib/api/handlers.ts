// Enveloppes de routes (SPEC §2). Une route = une enveloppe + un schéma Zod + un appel de service.
import { randomUUID } from "node:crypto";
import { unstable_rethrow } from "next/navigation";
import { z, type ZodType } from "zod";
import { isPlatformAdmin } from "@/lib/auth/admin";
import { readCustomerSession, type CustomerSession } from "@/lib/auth/customer";
import { authenticateDevice, touchDevice, type AuthenticatedDevice } from "@/lib/auth/device";
import { resolveOwnerSession, type OwnerUser } from "@/lib/auth/owner";
import { assertCan, type Permission, type Role } from "@/lib/auth/permissions";
import { findStaffSession, type StaffIdentity } from "@/lib/auth/staff";
import { assertDashboardWritable } from "@/lib/billing/subscription";
import { findMerchantByOwnerUserId } from "@/lib/db/admin";
import { withMerchant } from "@/lib/db/tenant";
import { assertRateLimit, rateLimitKeys } from "@/lib/fraud/rateLimit";
import type { Locale } from "@/lib/i18n/config";
import { requestLocale } from "@/lib/i18n/request";
import { ApiError, invalidInput, toErrorResponse, validationKey } from "./errors";
import { clientIp } from "./request";
import { errorCodeOf, instrumented } from "./request-log";

z.config(z.locales.fr());

// Messages de Zod dans la langue de la requête (les messages propres aux schémas passent par
// validationKey et sont traduits par toErrorResponse).
const ZOD_ERRORS: Record<Locale, z.core.$ZodErrorMap> = {
  fr: z.locales.fr().localeError,
  en: z.locales.en().localeError,
  it: z.locales.it().localeError,
  de: z.locales.de().localeError,
  nl: z.locales.nl().localeError,
};

type HandlerRouteContext = { params: Promise<Record<string, string | string[] | undefined>> };
export type RouteHandler = (request: Request, context: HandlerRouteContext) => Promise<Response>;

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const BODY_METHODS = new Set(["POST", "PUT", "PATCH"]);

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function toResponse(result: unknown): Response {
  return result instanceof Response ? result : json(result ?? { ok: true });
}

// Entrée validée = paramètres de requête, puis corps JSON, puis paramètres d'URL (prioritaires).
// Les schémas ne contiennent jamais de merchant_id (CLAUDE.md règle 4) ; Zod retire les clés inconnues.
async function readInput(request: Request, context: HandlerRouteContext): Promise<Record<string, unknown>> {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  let body: unknown = {};
  if (BODY_METHODS.has(request.method)) {
    const text = await request.text();
    if (text.trim()) {
      try {
        body = JSON.parse(text);
      } catch {
        throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "", message: validationKey("jsonBody") }] });
      }
    }
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ApiError(400, "INVALID_INPUT", { fields: [{ path: "", message: validationKey("jsonObject") }] });
  }
  return { ...query, ...body, ...(await context.params) };
}

function parseInput<S extends ZodType>(schema: S, raw: unknown, locale: Locale): z.output<S> {
  const result = schema.safeParse(raw, { error: ZOD_ERRORS[locale] });
  if (!result.success) throw invalidInput(result.error);
  return result.data;
}

const idempotencyKeySchema = z.uuid();

// ---------------------------------------------------------------------
// Comptoir
// ---------------------------------------------------------------------
export type CounterCtx = {
  merchantId: string;
  storeId: string;
  device: AuthenticatedDevice;
  staff: StaffIdentity | null;
  idempotencyKey: string | null;
  ip: string;
  locale: Locale; // langue de l'interface (cookie fp_locale, sinon navigateur)
};
export type StaffCounterCtx = CounterCtx & { staff: StaffIdentity };

type CounterOptions = {
  // « none » réservé aux routes sans écriture métier (ouverture/fermeture de session) :
  // pour elles, rejouer une clé n'a pas de sens (le jeton de session n'est jamais stocké en clair).
  idempotency?: "required" | "none";
};

export function counterHandler<S extends ZodType>(
  schema: S,
  fn: (ctx: StaffCounterCtx, input: z.output<S>) => Promise<unknown>,
  options?: CounterOptions & { requireStaff?: true },
): RouteHandler;
export function counterHandler<S extends ZodType>(
  schema: S,
  fn: (ctx: CounterCtx, input: z.output<S>) => Promise<unknown>,
  options: CounterOptions & { requireStaff: false },
): RouteHandler;
export function counterHandler<S extends ZodType>(
  schema: S,
  fn: (ctx: StaffCounterCtx, input: z.output<S>) => Promise<unknown>,
  options: CounterOptions & { requireStaff?: boolean } = {},
): RouteHandler {
  const requireStaff = options.requireStaff !== false;
  return instrumented(async (request, context, meta) => {
    const locale = requestLocale(request);
    try {
      // 1. Appareil (jeton haché, recherche hors RLS) : inconnu ou révoqué → 401.
      const device = await authenticateDevice(request.headers.get("authorization"));
      meta.merchantId = device.merchantId;
      meta.actor = `device:${device.id}`;

      // 2 + 3. last_seen_at (≤ 1 fois/min) et session employé, dans le contexte du commerce.
      const staffToken = request.headers.get("x-staff-session");
      const staff = await withMerchant(device.merchantId, async (tx) => {
        await touchDevice(tx, device.id);
        return requireStaff && staffToken ? findStaffSession(tx, device.id, staffToken) : null;
      });
      if (requireStaff && !staff) throw new ApiError(401, "STAFF_SESSION_EXPIRED");
      if (staff) meta.actor = `staff:${staff.id}`;

      // 4. Limite de débit par appareil.
      await assertRateLimit({ key: rateLimitKeys.device(device.id), limit: 120, windowSeconds: 60 });

      // 5. Idempotency-Key obligatoire pour les écritures.
      let idempotencyKey: string | null = null;
      if (WRITE_METHODS.has(request.method) && options.idempotency !== "none") {
        const parsed = idempotencyKeySchema.safeParse(request.headers.get("idempotency-key"));
        if (!parsed.success) throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED");
        idempotencyKey = parsed.data.toLowerCase();
      }

      // 6. Validation Zod.
      const input = parseInput(schema, await readInput(request, context), locale);

      // 7. Service métier. Si requireStaff est faux, la surcharge publique type `staff` comme nullable.
      const ctx: CounterCtx = {
        merchantId: device.merchantId,
        storeId: device.storeId,
        device,
        staff,
        idempotencyKey,
        ip: clientIp(request),
        locale,
      };
      return toResponse(await fn(ctx as StaffCounterCtx, input));
    } catch (error) {
      // 8. Format d'erreur unique ; toute erreur inattendue → 500 INTERNAL_ERROR.
      unstable_rethrow(error); // signaux internes de Next.js (pré-calcul, redirect…) : ne pas les avaler
      meta.errorCode = errorCodeOf(error);
      return toErrorResponse(error, locale);
    }
  });
}

// ---------------------------------------------------------------------
// Public (client final, activation d'appareil)
// ---------------------------------------------------------------------
export type PublicCtx = {
  ip: string;
  locale: Locale;
  // Session du cookie fp_customer signé (null si absent, altéré ou expiré).
  customer: CustomerSession | null;
};
export type CustomerCtx = PublicCtx & { customer: CustomerSession };

type PublicOptions = {
  rateLimit?: { scope: string; limit: number; windowSeconds: number };
};

export function publicHandler<S extends ZodType>(
  schema: S,
  fn: (ctx: CustomerCtx, input: z.output<S>) => Promise<unknown>,
  options: PublicOptions & { requireCustomer: true },
): RouteHandler;
export function publicHandler<S extends ZodType>(
  schema: S,
  fn: (ctx: PublicCtx, input: z.output<S>) => Promise<unknown>,
  options?: PublicOptions & { requireCustomer?: false },
): RouteHandler;
export function publicHandler<S extends ZodType>(
  schema: S,
  fn: (ctx: CustomerCtx, input: z.output<S>) => Promise<unknown>,
  options: PublicOptions & { requireCustomer?: boolean } = {},
): RouteHandler {
  return instrumented(async (request, context, meta) => {
    const locale = requestLocale(request);
    try {
      const ip = clientIp(request);
      if (options.rateLimit) {
        const { scope, limit, windowSeconds } = options.rateLimit;
        await assertRateLimit({ key: rateLimitKeys.ip(scope, ip), limit, windowSeconds });
      }
      const customer = await readCustomerSession(request);
      if (customer) {
        meta.actor = `customer:${customer.customerId}`;
        meta.merchantId = customer.merchantId;
      }
      if (options.requireCustomer && !customer) throw new ApiError(401, "UNAUTHENTICATED");
      const input = parseInput(schema, await readInput(request, context), locale);
      // Sans requireCustomer, la surcharge publique type `customer` comme nullable.
      return toResponse(await fn({ ip, locale, customer } as CustomerCtx, input));
    } catch (error) {
      unstable_rethrow(error); // signaux internes de Next.js (pré-calcul, redirect…) : ne pas les avaler
      meta.errorCode = errorCodeOf(error);
      return toErrorResponse(error, locale);
    }
  });
}

// ---------------------------------------------------------------------
// Tableau de bord (patron) — SPEC §2
// ---------------------------------------------------------------------
export type DashboardCtx = {
  merchantId: string;
  userId: string;
  role: Role;
  ip: string;
  locale: Locale;
  // En-tête Idempotency-Key s'il est fourni (UUID), sinon une clé neuve : le tableau de bord ne l'exige pas.
  idempotencyKey: string;
};

// Les cookies rafraîchis par Supabase sont reposés sur la réponse, quelle qu'elle soit.
function withCookies(response: Response, setCookies: string[]): Response {
  try {
    for (const cookie of setCookies) response.headers.append("Set-Cookie", cookie);
    return response;
  } catch {
    return response; // en-têtes figés (redirection) : la session sera rafraîchie au prochain appel
  }
}

export function dashboardHandler<S extends ZodType>(
  schema: S,
  fn: (ctx: DashboardCtx, input: z.output<S>) => Promise<unknown>,
  options: {
    permission: Permission;
    // Écriture permise même si l'abonnement est paused/canceled : payer (facturation) et
    // anonymiser un client (obligation RGPD) ne doivent jamais être bloqués par un impayé.
    allowWhenInactive?: boolean;
  },
): RouteHandler {
  return instrumented(async (request, context, meta) => {
    const locale = requestLocale(request);
    let setCookies: string[] = [];
    try {
      // Session Supabase → utilisateur → commerce (recherche hors RLS) → tout le reste dans withMerchant.
      const session = await resolveOwnerSession(request);
      setCookies = session.setCookies;
      if (!session.user) throw new ApiError(401, "UNAUTHENTICATED");
      const merchant = await findMerchantByOwnerUserId(session.user.id);
      // Connecté mais sans commerce : le tableau de bord affiche la création du compte.
      if (!merchant) throw new ApiError(401, "ACCOUNT_SETUP_REQUIRED");
      meta.actor = `owner:${session.user.id}`;
      meta.merchantId = merchant.merchantId;
      const role: Role = "owner"; // MVP : seul le propriétaire a un compte sur le tableau de bord
      assertCan(role, options.permission);
      if (WRITE_METHODS.has(request.method) && !options.allowWhenInactive) {
        await assertDashboardWritable(merchant.merchantId);
      }
      const key = idempotencyKeySchema.safeParse(request.headers.get("idempotency-key"));
      const input = parseInput(schema, await readInput(request, context), locale);
      const ctx: DashboardCtx = {
        merchantId: merchant.merchantId,
        userId: session.user.id,
        role,
        ip: clientIp(request),
        locale,
        idempotencyKey: key.success ? key.data.toLowerCase() : randomUUID(),
      };
      return withCookies(toResponse(await fn(ctx, input)), setCookies);
    } catch (error) {
      unstable_rethrow(error); // signaux internes de Next.js (pré-calcul, redirect…) : ne pas les avaler
      meta.errorCode = errorCodeOf(error);
      return withCookies(toErrorResponse(error, locale), setCookies);
    }
  });
}

// ---------------------------------------------------------------------
// Administrateur de la plateforme (lib/auth/admin.ts) : session Supabase + adresse dans ADMIN_EMAILS.
// ---------------------------------------------------------------------
export type AdminCtx = { userId: string; email: string; ip: string; locale: Locale };

export function adminHandler<S extends ZodType>(schema: S, fn: (ctx: AdminCtx, input: z.output<S>) => Promise<unknown>): RouteHandler {
  return instrumented(async (request, context, meta) => {
    const locale = requestLocale(request);
    let setCookies: string[] = [];
    try {
      const session = await resolveOwnerSession(request);
      setCookies = session.setCookies;
      if (!session.user) throw new ApiError(401, "UNAUTHENTICATED");
      if (!isPlatformAdmin(session.user.email)) throw new ApiError(403, "FORBIDDEN");
      meta.actor = `admin:${session.user.id}`;
      await assertRateLimit({ key: `admin:user:${session.user.id}`, limit: 120, windowSeconds: 60 });
      const input = parseInput(schema, await readInput(request, context), locale);
      const ctx: AdminCtx = { userId: session.user.id, email: session.user.email ?? "", ip: clientIp(request), locale };
      return withCookies(toResponse(await fn(ctx, input)), setCookies);
    } catch (error) {
      unstable_rethrow(error);
      meta.errorCode = errorCodeOf(error);
      return withCookies(toErrorResponse(error, locale), setCookies);
    }
  });
}

// Création du compte commerçant : session Supabase obligatoire, mais pas encore de commerce.
export function accountHandler<S extends ZodType>(
  schema: S,
  fn: (user: OwnerUser, input: z.output<S>, locale: Locale) => Promise<unknown>,
): RouteHandler {
  return instrumented(async (request, context, meta) => {
    const locale = requestLocale(request);
    let setCookies: string[] = [];
    try {
      const session = await resolveOwnerSession(request);
      setCookies = session.setCookies;
      if (!session.user) throw new ApiError(401, "UNAUTHENTICATED");
      meta.actor = `owner:${session.user.id}`;
      const input = parseInput(schema, await readInput(request, context), locale);
      return withCookies(toResponse(await fn(session.user, input, locale)), setCookies);
    } catch (error) {
      unstable_rethrow(error);
      meta.errorCode = errorCodeOf(error);
      return withCookies(toErrorResponse(error, locale), setCookies);
    }
  });
}
