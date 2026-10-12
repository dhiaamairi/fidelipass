// Accès HTTP à l'API Google Wallet (compte de service, portée wallet_object.issuer).
// Isolé ici pour être remplacé dans les tests : aucun appel réseau pendant `vitest`.
import { JWT } from "google-auth-library";
import { requireEnv } from "@/lib/db/client";

export type GoogleWalletRequest = { method: "GET" | "POST" | "PATCH" | "PUT"; path: string; body?: unknown };
export type GoogleWalletResponse = { status: number; data: unknown };
export type GoogleWalletHttp = (request: GoogleWalletRequest) => Promise<GoogleWalletResponse>;

const BASE_URL = "https://walletobjects.googleapis.com/walletobjects/v1";

export function googlePrivateKey(): string {
  return requireEnv("GOOGLE_SA_PRIVATE_KEY").replace(/\\n/g, "\n");
}

export function googleWalletConfigured(): boolean {
  return Boolean(process.env.GOOGLE_WALLET_ISSUER_ID && process.env.GOOGLE_SA_EMAIL && process.env.GOOGLE_SA_PRIVATE_KEY);
}

let client: JWT | undefined;

// Les réponses 4xx/5xx ne lèvent pas d'exception : l'appelant décide (409 = déjà créé, etc.).
export function createGoogleWalletHttp(): GoogleWalletHttp {
  return async ({ method, path, body }) => {
    client ??= new JWT({
      email: requireEnv("GOOGLE_SA_EMAIL"),
      key: googlePrivateKey(),
      scopes: ["https://www.googleapis.com/auth/wallet_object.issuer"],
    });
    const response = await client.request({
      url: `${BASE_URL}${path}`,
      method,
      data: body,
      validateStatus: () => true,
      timeout: 10_000,
    });
    return { status: response.status, data: response.data };
  };
}
