// Moteur de règles (SPEC §4) : fonctions pures, aucun accès à la base.
import { ApiError } from "@/lib/api/errors";

export type EarnRules = {
  type: "stamps" | "points";
  pointsPerUnit: number | string; // numeric(8,2) : Drizzle le renvoie en chaîne
};

// stamps : 1 par passage. points : floor(montant × points par unité), montant > 0 obligatoire.
// Calcul en centimes pour éviter les erreurs d'arrondi des flottants (0,29 × 100 = 28,999…).
// Règles bonus (multiplicateur par jour de la semaine) : V2, `at` est déjà prévu pour elles.
export function computeDelta(program: EarnRules, input: { amount?: number; at: Date }): number {
  if (program.type === "stamps") return 1;
  if (input.amount === undefined || !(input.amount > 0)) throw new ApiError(400, "AMOUNT_REQUIRED");
  const amountCents = Math.round(input.amount * 100);
  const rateCents = Math.round(Number(program.pointsPerUnit) * 100);
  return Math.floor((amountCents * rateCents) / 10_000);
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
