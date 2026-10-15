"use client";

import { XMarkIcon } from "@/components/icons";
import { SegmentedControl } from "@/components/segmented-control";
import { Button, Input, Switch } from "@/components/ui";
import type { BonusRule } from "@/lib/client/dashboard";
import { BONUS_MULTIPLIERS, bonusRuleSchema, describeBonusRule, MAX_BONUS_RULES, WEEKDAY_NAMES, WEEKDAY_ORDER } from "@/lib/loyalty/bonus";

const NEW_RULE: BonusRule = { weekdays: [2], multiplier: 2, from: null, to: null };

// Même contrôle que le serveur : une règle sans jour ou avec une fin avant le début est signalée.
export function bonusRulesIssue(rules: BonusRule[]): string | null {
  for (const rule of rules) {
    const parsed = bonusRuleSchema.safeParse(rule);
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "Règle incomplète";
  }
  return null;
}

// Règles bonus : « double tampon le mardi », « triple tampon le samedi de 14 h à 17 h »…
export function BonusRulesEditor({
  rules,
  onChange,
  type,
  disabled,
}: {
  rules: BonusRule[];
  onChange: (rules: BonusRule[]) => void;
  type: "stamps" | "points";
  disabled: boolean;
}) {
  const update = (index: number, patch: Partial<BonusRule>) => onChange(rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
  const multiplierOptions = BONUS_MULTIPLIERS.map((m) => ({ value: m, label: type === "stamps" ? (m === 2 ? "Double" : "Triple") : `× ${m}` }));

  return (
    <div className="flex flex-col gap-3">
      {rules.length === 0 && (
        <p className="text-sm text-muted">Aucune règle : chaque passage vaut {type === "stamps" ? "un tampon" : "ses points"}. Idéal pour remplir un jour creux.</p>
      )}
      {rules.map((rule, index) => (
        <div key={index} className="flex flex-col gap-3 rounded-2xl bg-fill p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium">{rule.weekdays.length > 0 ? describeBonusRule(rule, type) : "Choisissez au moins un jour"}</p>
            <button
              type="button"
              onClick={() => onChange(rules.filter((_, i) => i !== index))}
              disabled={disabled}
              aria-label="Supprimer cette règle"
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-fill-strong hover:text-ink disabled:opacity-50"
            >
              <XMarkIcon className="size-4" />
            </button>
          </div>
          <SegmentedControl
            label="Bonus"
            options={multiplierOptions}
            value={rule.multiplier}
            onChange={(multiplier) => update(index, { multiplier })}
            className="w-full sm:w-64"
          />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jours">
            {WEEKDAY_ORDER.map((day) => {
              const on = rule.weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  aria-label={WEEKDAY_NAMES[day]}
                  disabled={disabled}
                  onClick={() => update(index, { weekdays: on ? rule.weekdays.filter((d) => d !== day) : [...rule.weekdays, day].sort((a, b) => a - b) })}
                  className={`h-9 min-w-11 rounded-full px-3 text-sm font-semibold capitalize transition-colors duration-150 disabled:opacity-50 ${
                    on ? "bg-brand text-on-brand" : "bg-surface text-ink hover:bg-fill-strong"
                  }`}
                >
                  {WEEKDAY_NAMES[day].slice(0, 3)}
                </button>
              );
            })}
          </div>
          <Switch
            label="Seulement à certaines heures"
            hint={rule.from ? "Par exemple l'après-midi, quand c'est calme." : "Toute la journée."}
            checked={rule.from !== null}
            onChange={(on) => update(index, on ? { from: "14:00", to: "17:00" } : { from: null, to: null })}
            disabled={disabled}
          />
          {rule.from !== null && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>De</span>
              <Input type="time" value={rule.from} onChange={(e) => update(index, { from: e.target.value || "00:00" })} className="w-32" aria-label="Début" disabled={disabled} />
              <span>à</span>
              <Input type="time" value={rule.to ?? ""} onChange={(e) => update(index, { to: e.target.value || "23:59" })} className="w-32" aria-label="Fin" disabled={disabled} />
            </div>
          )}
        </div>
      ))}
      {rules.length < MAX_BONUS_RULES && (
        <Button variant="secondary" className="self-start" onClick={() => onChange([...rules, NEW_RULE])} disabled={disabled}>
          Ajouter une règle bonus
        </Button>
      )}
    </div>
  );
}
