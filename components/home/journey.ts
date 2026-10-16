// Parcours d'une carte sur la page d'accueil, piloté par le défilement : où en est la carte pour
// une progression donnée (0 en haut de la section, 1 en bas). Fonction pure, testée à part.

export type JourneyStage = "welcome" | "stamps" | "reward";

export const JOURNEY_STAGES: JourneyStage[] = ["welcome", "stamps", "reward"];

// Bornes de la progression : inscription jusqu'à 12 %, tampons jusqu'à 82 %, puis la récompense.
const STAMPS_FROM = 0.12;
const REWARD_FROM = 0.82;

export function journeyAt(progress: number, goal: number): { stage: JourneyStage; balance: number } {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  if (p < STAMPS_FROM) return { stage: "welcome", balance: 0 };
  if (p >= REWARD_FROM) return { stage: "reward", balance: goal };
  // Entre les deux : de 1 à goal − 1 tampons, à pas réguliers.
  const t = (p - STAMPS_FROM) / (REWARD_FROM - STAMPS_FROM);
  return { stage: "stamps", balance: Math.min(goal - 1, 1 + Math.floor(t * (goal - 1))) };
}

// Progression de la section à l'écran : 0 quand son haut touche le haut de la fenêtre, 1 quand son
// bas touche le bas de la fenêtre (la partie collante a alors fini son parcours).
export function sectionProgress(top: number, height: number, viewport: number): number {
  const travel = height - viewport;
  if (travel <= 0) return top <= 0 ? 1 : 0;
  return Math.min(1, Math.max(0, -top / travel));
}
