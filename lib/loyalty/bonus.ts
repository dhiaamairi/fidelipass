// Règles bonus du programme (dossier initial §8, « double tampon le mardi ») : fonctions pures,
// sans base, testées en unitaire. Une règle vaut certains jours, éventuellement sur une plage
// horaire, dans le fuseau du commerce. Plusieurs règles applicables : la plus forte l'emporte
// (jamais de cumul). Le tampon de bienvenue n'est jamais multiplié.
import { z } from "zod";

// Jours au format JavaScript (0 = dimanche), affichés du lundi au dimanche.
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const WEEKDAY_NAMES = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;
export const BONUS_MULTIPLIERS = [2, 3] as const;
export const MAX_BONUS_RULES = 10;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure invalide (HH:MM)");

export const bonusRuleSchema = z
  .object({
    weekdays: z
      .array(z.number().int().min(0).max(6))
      .min(1, "Choisissez au moins un jour")
      .max(7)
      .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
    multiplier: z.union([z.literal(2), z.literal(3)]),
    from: time.nullable().default(null),
    to: time.nullable().default(null),
  })
  .refine((rule) => (rule.from === null) === (rule.to === null), { message: "Indiquez le début et la fin", path: ["to"] })
  .refine((rule) => rule.from === null || rule.to === null || rule.from < rule.to, { message: "La fin doit suivre le début", path: ["to"] });

export const bonusRulesSchema = z.array(bonusRuleSchema).max(MAX_BONUS_RULES);
export type BonusRule = z.output<typeof bonusRuleSchema>;

// Lecture tolérante de la colonne : une règle illisible est ignorée, jamais une erreur au comptoir.
export function parseBonusRules(raw: unknown): BonusRule[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const parsed = bonusRuleSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

// Jour et heure locale du commerce (« 14:05 ») à un instant donné.
export function localMoment(at: Date, timezone: string): { weekday: number; time: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { weekday, time: `${get("hour")}:${get("minute")}` };
}

function applies(rule: BonusRule, moment: { weekday: number; time: string }): boolean {
  if (!rule.weekdays.includes(moment.weekday)) return false;
  if (rule.from === null || rule.to === null) return true;
  return moment.time >= rule.from && moment.time < rule.to; // fin exclue : « jusqu'à 17 h »
}

// Bonus en cours : multiplicateur le plus fort et, s'il s'arrête aujourd'hui, l'heure de fin.
export function activeBonus(rules: readonly BonusRule[], at: Date, timezone: string): { multiplier: number; until: string | null } | null {
  const moment = localMoment(at, timezone);
  let best: BonusRule | null = null;
  for (const rule of rules) {
    if (applies(rule, moment) && (!best || rule.multiplier > best.multiplier)) best = rule;
  }
  return best ? { multiplier: best.multiplier, until: best.to } : null;
}

export function bonusMultiplier(rules: readonly BonusRule[], at: Date, timezone: string): number {
  return activeBonus(rules, at, timezone)?.multiplier ?? 1;
}

// « 9 h », « 17 h 30 ».
export function hourLabel(value: string): string {
  const [h, m] = value.split(":");
  return m === "00" ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}

// « Double tampon », « Triple tampon », « Points × 2 ».
export function bonusName(multiplier: number, type: "stamps" | "points"): string {
  if (type === "points") return `Points × ${multiplier}`;
  return multiplier === 2 ? "Double tampon" : "Triple tampon";
}

function daysLabel(weekdays: readonly number[]): string {
  const ordered = WEEKDAY_ORDER.filter((d) => weekdays.includes(d));
  if (ordered.length === 7) return "tous les jours";
  const names = ordered.map((d) => WEEKDAY_NAMES[d]);
  if (names.length === 1) return `le ${names[0]}`;
  return `le ${names.slice(0, -1).join(", ")} et ${names.at(-1)}`;
}

// « Double tampon le mardi et jeudi de 14 h à 17 h » (programme à tampons) ou « Points × 2 … ».
export function describeBonusRule(rule: BonusRule, type: "stamps" | "points"): string {
  const what = bonusName(rule.multiplier, type);
  const hours = rule.from && rule.to ? ` de ${hourLabel(rule.from)} à ${hourLabel(rule.to)}` : "";
  return `${what} ${daysLabel(rule.weekdays)}${hours}`;
}
