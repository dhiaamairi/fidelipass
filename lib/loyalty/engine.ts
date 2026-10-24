// Moteur de règles (SPEC §4) : fonctions pures, aucun accès à la base.
import { ApiError } from "@/lib/api/errors";
import { bonusMultiplier, type BonusRule } from "./bonus";

export type EarnRules = {
  type: "stamps" | "points";
  pointsPerUnit: number | string; // numeric(8,2) : Drizzle le renvoie en chaîne
  bonusRules?: readonly BonusRule[];
};

// stamps : 1 par passage. points : floor(montant × points par unité), montant > 0 obligatoire.
// Calcul en centimes pour éviter les erreurs d'arrondi des flottants (0,29 × 100 = 28,999…).
// Règles bonus : la base est multipliée par la règle la plus forte applicable à `at`, jour et
// heure lus dans le fuseau du commerce (Europe/Paris par défaut).
export function computeDelta(program: EarnRules, input: { amount?: number; at: Date; timezone?: string }): number {
  const multiplier = bonusMultiplier(program.bonusRules ?? [], input.at, input.timezone ?? "Europe/Paris");
  if (program.type === "stamps") return multiplier;
  if (input.amount === undefined || !(input.amount > 0)) throw new ApiError(400, "AMOUNT_REQUIRED");
  const amountCents = Math.round(input.amount * 100);
  const rateCents = Math.round(Number(program.pointsPerUnit) * 100);
  return Math.floor((amountCents * rateCents) / 10_000) * multiplier;
}

// Toujours l'objectif FIGÉ sur la carte (CLAUDE.md règle 7), jamais celui du programme.
export function rewardAvailable(card: { balance: number; goal: number }): boolean {
  return card.balance >= card.goal;
}

export function progress(card: { balance: number; goal: number }): { current: number; goal: number; remaining: number } {
  return { current: card.balance, goal: card.goal, remaining: Math.max(0, card.goal - card.balance) };
}

export function rewardJustUnlocked(balanceBefore: number, balanceAfter: number, goal: number): boolean {
  return balanceBefore < goal && balanceAfter >= goal;
}

// « Presque là » (dossier initial §17) : tampons, il ne reste qu'un tampon ; points, il reste au
// plus 10 % de l'objectif. Vrai seulement au passage du seuil, sans atteindre l'objectif.
export function nearRewardThreshold(type: "stamps" | "points", goal: number): number {
  return type === "stamps" ? goal - 1 : goal - Math.max(1, Math.ceil(goal * 0.1));
}

export function nearRewardJustReached(type: "stamps" | "points", balanceBefore: number, balanceAfter: number, goal: number): boolean {
  const threshold = nearRewardThreshold(type, goal);
  return threshold > 0 && balanceBefore < threshold && balanceAfter >= threshold && balanceAfter < goal;
}
