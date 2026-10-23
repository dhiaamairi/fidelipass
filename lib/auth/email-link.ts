// Lien « Ne plus recevoir d'e-mails » des messages envoyés aux clients : JWT signé (clé dérivée
// propre à cet usage), placé après le « # » de l'adresse (jamais journalisé). Il ne permet que de
// se désinscrire, et reste valable tant que le client existe.
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import type { CustomerSession } from "@/lib/auth/customer";
import { deriveKey } from "@/lib/crypto/keys";

const ISSUER = "fidelipass";
const AUDIENCE = "fp_email_unsubscribe";

const claimsSchema = z.object({ sub: z.uuid(), mid: z.uuid() });

export async function signUnsubscribeToken(customer: CustomerSession): Promise<string> {
  return new SignJWT({ mid: customer.merchantId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(customer.customerId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .sign(deriveKey("email-unsubscribe"));
}

export async function verifyUnsubscribeToken(token: string): Promise<CustomerSession | null> {
  try {
    const { payload } = await jwtVerify(token, deriveKey("email-unsubscribe"), { algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE });
    const claims = claimsSchema.parse(payload);
    return { customerId: claims.sub, merchantId: claims.mid };
  } catch {
    return null;
  }
}
