// Signal APNs « la carte a changé » (SPEC §8.1) : HTTP/2, une connexion par lot, contenu vide ;
// l'iPhone vient ensuite chercher la nouvelle version sur le web service.
import http2 from "node:http2";
import { requireEnv } from "@/lib/db/client";

export type ApnsResult = { pushToken: string; status: number }; // status 0 = pas de réponse
export type ApnsTransport = (pushTokens: string[]) => Promise<ApnsResult[]>;

const APNS_HOST = "https://api.push.apple.com";
const REQUEST_TIMEOUT_MS = 10_000;

function pem(name: string): string {
  return requireEnv(name).replace(/\\n/g, "\n");
}

// `host` remplaçable pour les tests (serveur HTTP/2 local).
export function createApnsTransport(options: { host?: string } = {}): ApnsTransport {
  const host = options.host ?? APNS_HOST;
  return async (pushTokens) => {
    if (pushTokens.length === 0) return [];
    const tls = host.startsWith("https:")
      ? { cert: pem("APPLE_PASS_CERT"), key: pem("APPLE_PASS_KEY"), passphrase: process.env.APPLE_PASS_KEY_PASSPHRASE || undefined }
      : {};
    const session = http2.connect(host, tls);
    session.on("error", () => {}); // chaque requête en cours reçoit sa propre erreur (status 0)
    const topic = requireEnv("APPLE_PASS_TYPE_ID");
    try {
      return await Promise.all(
        pushTokens.map(
          (pushToken) =>
            new Promise<ApnsResult>((resolve) => {
              const request = session.request({
                ":method": "POST",
                ":path": `/3/device/${pushToken}`,
                "apns-topic": topic,
                "content-type": "application/json",
              });
              request.setTimeout(REQUEST_TIMEOUT_MS, () => {
                request.close();
                resolve({ pushToken, status: 0 });
              });
              request.on("response", (headers) => resolve({ pushToken, status: Number(headers[":status"]) }));
              request.on("error", () => resolve({ pushToken, status: 0 }));
              request.resume(); // corps de réponse ignoré
              request.end("{}");
            }),
        ),
      );
    } finally {
      session.close();
    }
  };
}
