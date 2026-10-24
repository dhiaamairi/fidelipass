// Administrateur de la plateforme FidéliPass : adresses e-mail listées dans ADMIN_EMAILS (variable
// d'environnement, séparées par des virgules), connectées par le même lien magique Supabase que les
// commerçants. Sans la variable, personne n'est administrateur.
export function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.includes("@")),
  );
}

export function isPlatformAdmin(email: string | null | undefined): boolean {
  return Boolean(email) && adminEmails().has(String(email).trim().toLowerCase());
}
