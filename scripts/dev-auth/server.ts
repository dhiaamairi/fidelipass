// Serveur de connexion local qui imite Supabase Auth, pour essayer le tableau de bord sur son
// ordinateur sans compte Supabase. Il ne couvre que ce que l'application appelle : demande d'un
// email de connexion, vérification du code à 6 chiffres ou du lien (token_hash, comme le modèle
// d'email de docs/supabase), lecture de l'utilisateur, rafraîchissement, déconnexion. Rien n'est
// envoyé par email : le lien et le code sont remis à `onMagicLink` (le terminal les affiche).
// Aucune vérification de signature : outil de développement uniquement, jamais à exposer sur
// Internet (il n'écoute que sur 127.0.0.1).
import { createHash, randomInt, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { z } from "zod";

export type DevAuthOptions = {
  users: Record<string, string>; // email → identifiant fixe (ex. patron de démonstration)
  appOrigin: string; // seule origine autorisée à appeler le serveur depuis le navigateur
  onMagicLink: (email: string, link: string, code: string) => void;
};

type User = ReturnType<typeof userRecord>;

const otpBody = z.object({ email: z.string().email() });
const verifyBody = z.union([
  z.object({ type: z.enum(["email", "magiclink", "signup"]), email: z.string().email(), token: z.string().min(1) }),
  z.object({ type: z.enum(["email", "magiclink", "signup"]), token_hash: z.string().min(1) }),
]);
const refreshBody = z.object({ refresh_token: z.string().min(1) });

const b64url = (data: string | Buffer) => Buffer.from(data).toString("base64url");

function userRecord(id: string, email: string) {
  const now = new Date().toISOString();
  return {
    id,
    aud: "authenticated",
    role: "authenticated",
    email,
    phone: "",
    email_confirmed_at: now,
    confirmed_at: now,
    last_sign_in_at: now,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    created_at: now,
    updated_at: now,
    is_anonymous: false,
  };
}

export function createDevAuthServer({ users, appOrigin, onMagicLink }: DevAuthOptions): Server {
  const ids = new Map(Object.entries(users));
  const otps = new Map<string, { code: string; tokenHash: string }>(); // email → dernier email envoyé (un seul valable)
  const sessions = new Map<string, string>(); // jeton d'accès → email
  const refreshTokens = new Map<string, string>(); // jeton de rafraîchissement → email

  const userFor = (email: string): User => {
    const id = ids.get(email) ?? randomUUID();
    ids.set(email, id);
    return userRecord(id, email);
  };

  function sessionFor(email: string) {
    const user = userFor(email);
    const now = Math.floor(Date.now() / 1000);
    // Jeton au format JWT (lisible par la bibliothèque), signature factice.
    const payload = { sub: user.id, email, aud: "authenticated", role: "authenticated", iat: now, exp: now + 3600, session_id: randomUUID() };
    const accessToken = `${b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${b64url(JSON.stringify(payload))}.${b64url(randomUUID())}`;
    const refreshToken = randomUUID();
    sessions.set(accessToken, email);
    refreshTokens.set(refreshToken, email);
    return { access_token: accessToken, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: refreshToken, user };
  }

  const cors = {
    "Access-Control-Allow-Origin": appOrigin,
    "Access-Control-Allow-Credentials": "true",
  };

  function send(res: ServerResponse, status: number, body?: unknown) {
    res.writeHead(status, { "Content-Type": "application/json", ...cors });
    res.end(body === undefined ? "" : JSON.stringify(body));
  }

  const error = (res: ServerResponse, status: number, code: string, msg: string) => send(res, status, { code: status, error_code: code, msg });

  async function readJson(req: IncomingMessage): Promise<unknown> {
    let raw = "";
    for await (const chunk of req) raw += String(chunk);
    try {
      return raw ? (JSON.parse(raw) as unknown) : {};
    } catch {
      return null;
    }
  }

  return createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        ...cors,
        "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] ?? "*",
        "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
      });
      return res.end();
    }
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const body = await readJson(req);
    const bearer = (req.headers.authorization ?? "").replace(/^Bearer /i, "");

    if (req.method === "POST" && url.pathname === "/auth/v1/otp") {
      const input = otpBody.safeParse(body);
      if (!input.success) return error(res, 400, "validation_failed", "email requis");
      const email = input.data.email.toLowerCase();
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      const tokenHash = createHash("sha256").update(`${email}:${code}:${randomUUID()}`).digest("hex");
      otps.set(email, { code, tokenHash });
      onMagicLink(email, `${appOrigin}/auth/confirm?token_hash=${tokenHash}&type=email`, code);
      return send(res, 200, {});
    }

    if (req.method === "POST" && url.pathname === "/auth/v1/verify") {
      const input = verifyBody.safeParse(body);
      if (!input.success) return error(res, 400, "validation_failed", "code ou lien requis");
      const data = input.data;
      const match = [...otps].find(([email, otp]) =>
        "token_hash" in data ? otp.tokenHash === data.token_hash : email === data.email.toLowerCase() && otp.code === data.token,
      );
      if (!match) return error(res, 403, "otp_expired", "Token has expired or is invalid");
      otps.delete(match[0]); // un code ne sert qu'une fois
      return send(res, 200, sessionFor(match[0]));
    }

    if (req.method === "POST" && url.pathname === "/auth/v1/token") {
      const grant = url.searchParams.get("grant_type");
      if (grant === "refresh_token") {
        const input = refreshBody.safeParse(body);
        const email = input.success ? refreshTokens.get(input.data.refresh_token) : undefined;
        if (!email) return error(res, 400, "refresh_token_not_found", "session expirée");
        return send(res, 200, sessionFor(email));
      }
      return error(res, 400, "unsupported_grant_type", "type de demande non pris en charge");
    }

    if (req.method === "GET" && url.pathname === "/auth/v1/user") {
      const email = sessions.get(bearer);
      if (!email) return error(res, 403, "bad_jwt", "session inconnue");
      return send(res, 200, userFor(email));
    }

    if (req.method === "POST" && url.pathname === "/auth/v1/logout") {
      sessions.delete(bearer);
      return send(res, 204);
    }

    return error(res, 404, "not_found", "non pris en charge par le serveur de connexion local");
  });
}
