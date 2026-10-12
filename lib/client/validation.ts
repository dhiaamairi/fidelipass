// Contrôles affichés pendant la saisie, pour corriger avant d'envoyer. Le serveur reste seul juge
// (schémas Zod) : ces règles reprennent les siennes sans les remplacer.

const FIRST_NAME = /^[\p{L}\p{M}][\p{L}\p{M}' -]*$/u;

export function firstNameError(value: string): string | null {
  const name = value.trim();
  if (!name) return "Prénom obligatoire";
  if (name.length > 50) return "50 caractères maximum";
  if (!FIRST_NAME.test(name)) return "Lettres, espaces, apostrophes et tirets seulement";
  return null;
}

// Numéro saisi librement (espaces, points, tirets, indicatif) : le serveur le normalise.
export function phoneError(value: string): string | null {
  const raw = value.trim();
  if (!raw) return "Numéro obligatoire";
  if (!/^\+?[\d\s.()-]+$/.test(raw)) return "Chiffres uniquement";
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 9) return "Numéro incomplet";
  if (digits.length > 15) return "Numéro trop long";
  return null;
}

export function emailError(value: string): string | null {
  const email = value.trim();
  if (!email) return "Adresse obligatoire";
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? null : "Adresse email incomplète";
}

export function pinError(value: string): string | null {
  return /^\d{4}$/.test(value) ? null : "4 chiffres";
}

export function rangeError(value: number, min: number, max: number): string | null {
  return Number.isInteger(value) && value >= min && value <= max ? null : `Entre ${min} et ${max}`;
}
