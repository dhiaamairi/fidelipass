// Messages automatiques (dossier initial §17) : marche/arrêt et texte de chacun, réglés par le
// patron et stockés dans merchants.automations. Module pur : partagé par le serveur et l'aperçu.
//   - welcome, reward : messages de la carte elle-même, toutes offres, sans accord marketing ;
//   - near_reward (« Presque là ») : état de la carte, sans accord marketing, offre Pro ;
//   - birthday, winback : offres commerciales, accord marketing obligatoire, offre Pro.
import { z } from "zod";
import messages from "@/messages/fr.json";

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
  .refine((changes) => Object.keys(changes).length > 0, "Aucune modification");

const texts = messages.automations;

export const DEFAULT_AUTOMATIONS: Automations = {
  welcome: { enabled: true, header: texts.welcomeHeader, body: texts.welcomeBody },
  near_reward: { enabled: true, header: texts.nearRewardHeader, body: texts.nearRewardBody },
  reward: { enabled: true, header: texts.rewardHeader, body: texts.rewardBody },
  birthday: { enabled: true, header: texts.birthdayHeader, body: texts.birthdayBody },
  winback: { enabled: true, header: texts.winbackHeader, body: texts.winbackBody, days: 30 },
};

// Lecture tolérante de la colonne : un réglage illisible reprend sa valeur par défaut.
export function parseAutomations(raw: unknown): Automations {
  const stored = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const shapes = automationsSchema.shape;
  const result = { ...DEFAULT_AUTOMATIONS };
  for (const kind of AUTOMATION_KINDS) {
    const parsed = shapes[kind].safeParse(stored[kind]);
    if (parsed.success) Object.assign(result, { [kind]: parsed.data });
  }
  return result;
}
