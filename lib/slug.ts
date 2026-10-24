// Adresse de la page d'un commerce (<site>/<slug>) : même calcul dans le navigateur (aperçu
// pendant la saisie) et sur le serveur (seul juge, qui vérifie aussi qu'elle est libre).
export const SLUG_PATTERN = /^[a-z0-9-]{2,48}$/;

export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
}
