// Textes d'une carte : le compteur en haut à droite et les deux champs sous le bandeau. Mêmes
// libellés et mêmes valeurs sur la carte web, Apple Wallet et Google Wallet.
import { FIELD_LABELS, type CardDesign, type FieldKind } from "./schema";

export type CardTextContext = {
  type: "stamps" | "points";
  balance: number;
  goal: number;
  rewardLabel: string;
  firstName: string | null;
};

// `key` : unique sur la carte (Apple et Google refusent deux champs de même identifiant, or le
// patron peut choisir deux fois le même contenu).
export type CardField = { key: string; kind: FieldKind; label: string; value: string };

// Notification d'Apple Wallet quand le compteur change (%@ : nouvelle valeur, « 4 / 8 »). La page
// d'accueil montre ce même message.
export const BALANCE_CHANGE_MESSAGE = "Votre carte : %@";

// Récompenses en attente : chaque objectif atteint en vaut une (le solde peut le dépasser).
export function rewardsAvailable(balance: number, goal: number): number {
  return goal > 0 ? Math.floor(Math.max(0, balance) / goal) : 0;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

function fieldValue(field: CardDesign["fields"][number], ctx: CardTextContext): string {
  const unit = ctx.type === "stamps" ? ["tampon", "tampons"] : ["point", "points"];
  switch (field.kind) {
    case "firstName":
      return ctx.firstName ?? "—";
    case "reward":
      return ctx.rewardLabel;
    case "remaining": {
      const left = ctx.goal - Math.max(0, ctx.balance);
      return left <= 0 ? "Récompense prête" : plural(left, unit[0] ?? "", unit[1] ?? "");
    }
    case "rewardsAvailable": {
      const n = rewardsAvailable(ctx.balance, ctx.goal);
      return n === 0 ? "Aucune pour l'instant" : plural(n, "disponible", "disponibles");
    }
    case "custom":
      return field.value || "—";
    case "none":
      return "";
  }
}

export function cardTexts(design: CardDesign, ctx: CardTextContext): { header: { label: string; value: string }; fields: CardField[] } {
  const header = {
    label: (design.balanceLabel || (ctx.type === "stamps" ? "Tampons" : "Points")).toUpperCase(),
    value: ctx.type === "stamps" ? `${ctx.balance} / ${ctx.goal}` : String(ctx.balance),
  };
  const fields = design.fields.flatMap((f, i) =>
    f.kind === "none" ? [] : [{ key: `field${i + 1}`, kind: f.kind, label: (f.label || FIELD_LABELS[f.kind]).toUpperCase(), value: fieldValue(f, ctx) }],
  );
  return { header, fields };
}
