// Cookie client fp_customer (SPEC §1) : JWT HS256 signé (jose), 1 an, httpOnly, Secure, SameSite=Lax.
// Il contient l'identifiant du client et celui de son commerce : c'est d'eux que viennent les droits.
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { deriveKey } from "@/lib/crypto/keys";

export const CUSTOMER_COOKIE = "fp_customer";
const MAX_AGE_SECONDS = 365 * 24 * 60 * 60;
const ISSUER = "fidelipass";
const AUDIENCE = "fp_customer";

export type CustomerSession = { customerId: string; merchantId: string };

const claimsSchema = z.object({ sub: z.uuid(), mid: z.uuid() });

export async function signCustomerToken(session: CustomerSession): Promise<string> {
  return new SignJWT({ mid: session.merchantId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.customerId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(deriveKey("customer-cookie"));
}

export async function verifyCustomerToken(token: string): Promise<CustomerSession | null> {
  try {
    const { payload } = await jwtVerify(token, deriveKey("customer-cookie"), {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    const claims = claimsSchema.parse(payload);
    return { customerId: claims.sub, merchantId: claims.mid };
  } catch {
    return null; // signature, expiration ou contenu invalide : pas de session
  }
}

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=") || null;
  }
  return null;
}

export async function readCustomerSession(request: Request): Promise<CustomerSession | null> {
  const token = readCookie(request, CUSTOMER_COOKIE);
  return token ? verifyCustomerToken(token) : null;
}

export function customerCookieHeader(token: string): string {
  return `${CUSTOMER_COOKIE}=${token}; Path=/; Max-Age=${MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearCustomerCookieHeader(): string {
  return `${CUSTOMER_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

// Réponse JSON qui pose le cookie du client.
export async function withCustomerCookie(session: CustomerSession, data: unknown, status = 200): Promise<Response> {
  return Response.json(data, {
    status,
    headers: { "Set-Cookie": customerCookieHeader(await signCustomerToken(session)), "Cache-Control": "no-store" },
  });
}
