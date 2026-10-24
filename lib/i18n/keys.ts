// Clé de message de validation, utilisable partout (schémas partagés avec le navigateur compris) :
// le texte est traduit par toErrorResponse dans la langue de la requête. Variables éventuelles
// encodées après « ? » (« @validation.imageTooHeavy?{"max":512} »).
import type { MessageVars } from "./format";
import type { MessageKey } from "./types";

export const VALIDATION_PREFIX = "@validation.";

export function validationKey(key: MessageKey<"validation">, vars?: MessageVars): string {
  return `${VALIDATION_PREFIX}${key}${vars ? `?${JSON.stringify(vars)}` : ""}`;
}

export function parseValidationKey(message: string): { key: string; vars?: MessageVars } | null {
  if (!message.startsWith(VALIDATION_PREFIX)) return null;
  const rest = message.slice(VALIDATION_PREFIX.length);
  const split = rest.indexOf("?");
  if (split === -1) return { key: rest };
  try {
    return { key: rest.slice(0, split), vars: JSON.parse(rest.slice(split + 1)) as MessageVars };
  } catch {
    return { key: rest.slice(0, split) };
  }
}
