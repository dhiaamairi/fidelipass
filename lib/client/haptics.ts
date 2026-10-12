// Vibrations courtes, réservées aux moments qui comptent (tampon validé, récompense, erreur), et
// déclenchées en même temps que le retour visuel. Sans effet là où l'API n'existe pas (iPhone).
const PATTERNS = {
  tap: [8],
  success: [14, 60, 22],
  error: [40, 50, 40],
} as const;

export type HapticKind = keyof typeof PATTERNS;

export function haptic(kind: HapticKind): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate([...PATTERNS[kind]]);
  } catch {
    // vibration refusée par le navigateur : le retour visuel suffit
  }
}
