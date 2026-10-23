// Jeton de reprise de la carte web installée sur l'écran d'accueil. Sur iPhone, une page ajoutée à
// l'écran d'accueil a ses propres cookies, séparés de Safari : à la première ouverture, le cookie
// fp_customer manque. Le lien d'ouverture porte donc ce jeton après le « # » (jamais envoyé au
// serveur, donc jamais journalisé) ; la page l'échange contre le cookie. Il ne vaut que pour une
// carte, et seulement tant qu'elle est active (vérifié à l'échange).
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { deriveKey } from "@/lib/crypto/keys";

const MAX_AGE_SECONDS = 365 * 24 * 60 * 60; // comme le cookie
const ISSUER = "fidelipass";
const AUDIENCE = "fp_card_resume";

export type CardResume = { customerId: string; merchantId: string; cardId: string };

const claimsSchema = z.object({ sub: z.uuid(), mid: z.uuid(), cid: z.uuid() });

export async function signCardResumeToken(resume: CardResume): Promise<string> {
  return new SignJWT({ mid: resume.merchantId, cid: resume.cardId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(resume.customerId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(deriveKey("card-resume"));
}

export async function verifyCardResumeToken(token: string): Promise<CardResume | null> {
  try {
    const { payload } = await jwtVerify(token, deriveKey("card-resume"), { algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE });
    const claims = claimsSchema.parse(payload);
    return { customerId: claims.sub, merchantId: claims.mid, cardId: claims.cid };
  } catch {
    return null; // signature, expiration ou contenu invalide
  }
}
