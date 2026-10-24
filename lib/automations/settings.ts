// Messages automatiques (dossier initial §17) : marche/arrêt et texte de chacun, réglés par le
// patron et stockés dans merchants.automations. Module pur : partagé par le serveur et l'aperçu.
//   - welcome, reward : messages de la carte elle-même, toutes offres, sans accord marketing ;
//   - near_reward (« Presque là ») : état de la carte, sans accord marketing, offre Pro ;
//   - birthday, winback : offres commerciales, accord marketing obligatoire, offre Pro.
// Texte proposé (non modifié par le patron) : envoyé dans la langue de chaque client. Texte
// réécrit par le patron : envoyé tel quel, dans la langue du commerce.
import { z } from "zod";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n/config";
import { validationKey } from "@/lib/i18n/keys";
import { localizeTokens } from "@/lib/messaging/tokens";
import de from "@/messages/de/automations.json";
import en from "@/messages/en/automations.json";
import fr from "@/messages/fr/automations.json";
import it from "@/messages/it/automations.json";
import nl from "@/messages/nl/automations.json";

export const AUTOMATION_KINDS = ["welcome", "near_reward", "reward", "birthday", "winback"] as const;
export type AutomationKind = (typeof AUTOMATION_KINDS)[number];

export const PRO_AUTOMATIONS: readonly AutomationKind[] = ["near_reward", "birthday", "winback"];
export const MARKETING_AUTOMATIONS: readonly AutomationKind[] = ["birthday", "winback"];
export const WINBACK_DAYS = [30, 45, 60, 90] as const;

export const HEADER_MAX = 40;
export const BODY_MAX = 160;

const messageSchema = z.object({
  enabled: z.boolean(),
  header: z.string().trim().min(2).max(HEADER_MAX),
  body: z.string().trim().min(2).max(BODY_MAX),
});
const winbackSchema = messageSchema.extend({ days: z.union([z.literal(30), z.literal(45), z.literal(60), z.literal(90)]) });

export const automationsSchema = z.object({
  welcome: messageSchema,
  near_reward: messageSchema,
  reward: messageSchema,
  birthday: messageSchema,
  winback: winbackSchema,
});
export type Automations = z.infer<typeof automationsSchema>;
export type AutomationMessage = z.infer<typeof messageSchema>;

// Modification partielle envoyée par le tableau de bord : un message à la fois ou plusieurs.
export const automationsChangesSchema = automationsSchema
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, validationKey("noChanges"));

const PROPOSED: Record<Locale, typeof fr> = { fr, en, it, de, nl };

// Textes proposés dans une langue, variables comprises ({commerce}, {merchant}, {geschaeft}…).
export function defaultAutomations(locale: Locale = DEFAULT_LOCALE): Automations {
  const text = (kind: AutomationKind) => ({
    header: localizeTokens(PROPOSED[locale][kind].header, locale),
    body: localizeTokens(PROPOSED[locale][kind].body, locale),
  });
  return {
    welcome: { enabled: true, ...text("welcome") },
    near_reward: { enabled: true, ...text("near_reward") },
    reward: { enabled: true, ...text("reward") },
    birthday: { enabled: true, ...text("birthday") },
    winback: { enabled: true, ...text("winback"), days: 30 },
  };
}

const PROPOSED_SETTINGS = Object.fromEntries(LOCALES.map((locale) => [locale, defaultAutomations(locale)])) as Record<Locale, Automations>;
export const DEFAULT_AUTOMATIONS: Automations = PROPOSED_SETTINGS[DEFAULT_LOCALE];

// Réglages lisibles enregistrés par le patron, message par message.
function storedSettings(raw: unknown): Partial<Automations> {
  const stored = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const result: Partial<Automations> = {};
  for (const kind of AUTOMATION_KINDS) {
    const parsed = automationsSchema.shape[kind].safeParse(stored[kind]);
    if (parsed.success) Object.assign(result, { [kind]: parsed.data });
  }
  return result;
}

// Texte identique au texte proposé dans l'une des langues (message seulement coupé ou rallumé) :
// il reste « proposé » et suit la langue de lecture.
function isProposedText(kind: AutomationKind, message: AutomationMessage): boolean {
  return LOCALES.some((locale) => {
    const proposed = PROPOSED_SETTINGS[locale][kind];
    return proposed.header === message.header && proposed.body === message.body;
  });
}

// Messages dont le patron a réécrit le texte : les autres gardent le texte proposé.
export function customizedKinds(raw: unknown): AutomationKind[] {
  const stored = storedSettings(raw);
  return AUTOMATION_KINDS.filter((kind) => {
    const message = stored[kind];
    return message !== undefined && !isProposedText(kind, message);
  });
}

// Lecture tolérante de la colonne : un réglage illisible reprend sa valeur par défaut ; un texte
// proposé est donné dans la langue demandée.
export function parseAutomations(raw: unknown, locale: Locale = DEFAULT_LOCALE): Automations {
  const result = defaultAutomations(locale);
  for (const [kind, message] of Object.entries(storedSettings(raw)) as [AutomationKind, AutomationMessage][]) {
    const text = isProposedText(kind, message) ? { header: result[kind].header, body: result[kind].body } : {};
    Object.assign(result, { [kind]: { ...message, ...text } });
  }
  return result;
}

// Valeur à enregistrer : les réglages déjà enregistrés et les modifications, sans figer le texte
// proposé des messages jamais touchés.
export function mergeAutomations(raw: unknown, changes: Partial<Automations>): Partial<Automations> {
  return { ...storedSettings(raw), ...changes };
}
