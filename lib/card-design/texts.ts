// Textes d'une carte : le compteur en haut à droite et les deux champs sous le bandeau. Mêmes
// libellés et mêmes valeurs sur la carte web, Apple Wallet et Google Wallet.
import type { Translator } from "@/lib/i18n/translator";
import frCommon from "@/messages/fr/common.json";
import type { CardDesign, FieldKind } from "./schema";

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

// Récompenses en attente : chaque objectif atteint en vaut une (le solde peut le dépasser).
export function rewardsAvailable(balance: number, goal: number): number {
  return goal > 0 ? Math.floor(Math.max(0, balance) / goal) : 0;
}

// Libellé par défaut d'un champ (le patron peut écrire le sien dans l'éditeur).
export function fieldLabel(kind: FieldKind, t: Translator<"common">): string {
  return kind === "none" ? "" : t(`card.fields.${kind}`);
}

// Libellé affiché : celui du patron, sauf s'il est vide ou resté au libellé français par défaut
// (« Prénom », « Récompense » des anciens designs) : il suit alors la langue de la carte.
function shownLabel(field: CardDesign["fields"][number], t: Translator<"common">): string {
  const frenchDefault = field.kind === "none" ? "" : frCommon.card.fields[field.kind];
  return field.label && field.label !== frenchDefault ? field.label : fieldLabel(field.kind, t);
}

function fieldValue(field: CardDesign["fields"][number], ctx: CardTextContext, t: Translator<"common">): string {
  switch (field.kind) {
    case "firstName":
      return ctx.firstName ?? "—";
    case "reward":
      return ctx.rewardLabel;
    case "remaining": {
      const left = ctx.goal - Math.max(0, ctx.balance);
      if (left <= 0) return t("card.rewardReady");
      return t("card.countUnit", { count: left, unit: t(ctx.type === "stamps" ? "card.units.stamps" : "card.units.points", { count: left }) });
    }
    case "rewardsAvailable": {
      const n = rewardsAvailable(ctx.balance, ctx.goal);
      return n === 0 ? t("card.noneYet") : t("card.available", { count: n });
    }
    case "custom":
      return field.value || "—";
    case "none":
      return "";
  }
}

// `t` : messages « common » dans la langue de la carte (navigateur, ou langue du client pour le Wallet).
export function cardTexts(
  design: CardDesign,
  ctx: CardTextContext,
  t: Translator<"common">,
): { header: { label: string; value: string }; fields: CardField[] } {
  const header = {
    label: (design.balanceLabel || t(ctx.type === "stamps" ? "card.stamps" : "card.points")).toLocaleUpperCase(t.locale),
    value: ctx.type === "stamps" ? `${ctx.balance} / ${ctx.goal}` : String(ctx.balance),
  };
  const fields = design.fields.flatMap((f, i) =>
    f.kind === "none"
      ? []
      : [{ key: `field${i + 1}`, kind: f.kind, label: shownLabel(f, t).toLocaleUpperCase(t.locale), value: fieldValue(f, ctx, t) }],
  );
  return { header, fields };
}
