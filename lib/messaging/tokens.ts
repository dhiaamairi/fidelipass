// Variables des messages écrits par le patron (automatisations, campagnes), remplacées carte par
// carte au moment de l'envoi. Fonctions pures, utilisées aussi par l'aperçu du tableau de bord.
// Les anciennes variables {balance} et {goal} (campagnes déjà écrites) restent comprises.

export type MessageContext = {
  firstName: string;
  merchant: string;
  reward: string;
  type: "stamps" | "points";
  balance: number;
  goal: number;
};

export const MESSAGE_TOKENS = [
  { token: "{prenom}", label: "Prénom" },
  { token: "{recompense}", label: "Récompense" },
  { token: "{reste}", label: "Ce qu'il reste" },
  { token: "{solde}", label: "Solde (4 / 10)" },
  { token: "{objectif}", label: "Objectif" },
  { token: "{commerce}", label: "Commerce" },
] as const;

// « 1 tampon », « 0 point », « 3 tampons » : en français, 0 et 1 sont au singulier.
export function countLabel(count: number, type: "stamps" | "points"): string {
  const unit = type === "stamps" ? "tampon" : "point";
  return `${count} ${Math.abs(count) >= 2 ? `${unit}s` : unit}`;
}

// Seules les variables dont la valeur est connue sont remplacées : un message peut être rempli
// en deux temps (le commerce à la création de la campagne, le solde carte par carte).
export function fillMessage(text: string, ctx: Partial<MessageContext>): string {
  const card = ctx.balance !== undefined && ctx.goal !== undefined ? { balance: ctx.balance, goal: ctx.goal } : null;
  const values: Record<string, string | undefined> = {
    prenom: ctx.firstName,
    commerce: ctx.merchant,
    merchant: ctx.merchant,
    recompense: ctx.reward,
    reward: ctx.reward,
    solde: card ? `${card.balance} / ${card.goal}` : undefined,
    reste: card && ctx.type ? countLabel(Math.max(0, card.goal - card.balance), ctx.type) : undefined,
    objectif: card && ctx.type ? countLabel(card.goal, ctx.type) : undefined,
    balance: card ? String(card.balance) : undefined,
    goal: card ? String(card.goal) : undefined,
  };
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (Object.hasOwn(values, key) ? values[key] : undefined) ?? match);
}
