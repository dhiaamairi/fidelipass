// Retrait des données personnelles avant tout journal ou envoi à Sentry (CLAUDE.md règle 9).

// Numéros de téléphone (8 chiffres ou plus, séparateurs compris) et adresses email.
export function maskPersonalData(text: string): string {
  return text
    .replace(/\+?\d[\d\s.-]{6,}\d/g, "[numéro masqué]")
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+/g, "[email masqué]");
}

// Les erreurs de requête Drizzle recopient la requête ET ses paramètres dans leur message
// (« Failed query: … params: +33612345678 »). On garde l'erreur PostgreSQL d'origine, sans valeurs.
export function safeErrorDetails(error: unknown): { name: string; message: string; pgCode?: string } {
  let current: unknown = error;
  for (let depth = 0; depth < 5; depth++) {
    const candidate = current as { query?: unknown; params?: unknown; cause?: unknown } | null;
    if (candidate && typeof candidate === "object" && "query" in candidate && "params" in candidate && candidate.cause) {
      current = candidate.cause;
      continue;
    }
    break;
  }
  if (current instanceof Error) {
    const code = (current as { code?: unknown }).code;
    return {
      name: current.name,
      message: maskPersonalData(current.message).slice(0, 500),
      ...(typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? { pgCode: code } : {}),
    };
  }
  return { name: "NonError", message: maskPersonalData(String(error)).slice(0, 500) };
}
