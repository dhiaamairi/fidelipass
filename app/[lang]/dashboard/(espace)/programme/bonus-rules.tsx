"use client";

import { XMarkIcon } from "@/components/icons";
import { SegmentedControl } from "@/components/segmented-control";
import { Button, Input, Switch } from "@/components/ui";
import type { BonusRule } from "@/lib/client/dashboard";
import { useT } from "@/lib/i18n/client";
import type { Translator } from "@/lib/i18n/translator";
import { BONUS_MULTIPLIERS, bonusRuleSchema, describeBonusRule, MAX_BONUS_RULES, WEEKDAY_ORDER, weekdayName } from "@/lib/loyalty/bonus";

const NEW_RULE: BonusRule = { weekdays: [2], multiplier: 2, from: null, to: null };

// Même contrôle que le serveur : une règle sans jour ou avec une fin avant le début est signalée.
export function bonusRulesIssue(rules: BonusRule[], t: Translator<"editor">): string | null {
  for (const rule of rules) {
    if (rule.weekdays.length === 0) return t("bonus.needDay");
    if ((rule.from === null) !== (rule.to === null)) return t("bonus.needBoth");
    if (rule.from !== null && rule.to !== null && rule.from >= rule.to) return t("bonus.endAfterStart");
    if (!bonusRuleSchema.safeParse(rule).success) return t("bonus.incomplete");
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
  const t = useT("editor");
  const common = useT("common");
  const update = (index: number, patch: Partial<BonusRule>) => onChange(rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
  const multiplierOptions = BONUS_MULTIPLIERS.map((m) => ({ value: m, label: type === "stamps" ? (m === 2 ? t("bonus.double") : t("bonus.triple")) : `× ${m}` }));

  return (
    <div className="flex flex-col gap-3">
      {rules.length === 0 && <p className="text-sm text-muted">{t(type === "stamps" ? "bonus.noneStamps" : "bonus.nonePoints")}</p>}
      {rules.map((rule, index) => (
        <div key={index} className="flex flex-col gap-3 rounded-2xl bg-fill p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium">{rule.weekdays.length > 0 ? describeBonusRule(rule, type, common) : t("bonus.needDay")}</p>
            <button
              type="button"
              onClick={() => onChange(rules.filter((_, i) => i !== index))}
              disabled={disabled}
              aria-label={t("bonus.remove")}
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-fill-strong hover:text-ink disabled:opacity-50"
            >
              <XMarkIcon className="size-4" />
            </button>
          </div>
          <SegmentedControl
            label={t("bonus.label")}
            options={multiplierOptions}
            value={rule.multiplier}
            onChange={(multiplier) => update(index, { multiplier })}
            className="w-full sm:w-64"
          />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("bonus.days")}>
            {WEEKDAY_ORDER.map((day) => {
              const on = rule.weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  aria-label={weekdayName(day, t.locale)}
                  disabled={disabled}
                  onClick={() => update(index, { weekdays: on ? rule.weekdays.filter((d) => d !== day) : [...rule.weekdays, day].sort((a, b) => a - b) })}
                  className={`h-9 min-w-11 rounded-full px-3 text-sm font-semibold capitalize transition-colors duration-150 disabled:opacity-50 ${
                    on ? "bg-brand text-on-brand" : "bg-surface text-ink hover:bg-fill-strong"
                  }`}
                >
                  {weekdayName(day, t.locale, "short").replace(/\.$/, "")}
                </button>
              );
            })}
          </div>
          <Switch
            label={t("bonus.hoursOnly")}
            hint={rule.from ? t("bonus.hoursHint") : t("bonus.allDay")}
            checked={rule.from !== null}
            onChange={(on) => update(index, on ? { from: "14:00", to: "17:00" } : { from: null, to: null })}
            disabled={disabled}
          />
          {rule.from !== null && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>{t("bonus.from")}</span>
              <Input type="time" value={rule.from} onChange={(e) => update(index, { from: e.target.value || "00:00" })} className="w-32" aria-label={t("bonus.start")} disabled={disabled} />
              <span>{t("bonus.to")}</span>
              <Input type="time" value={rule.to ?? ""} onChange={(e) => update(index, { to: e.target.value || "23:59" })} className="w-32" aria-label={t("bonus.end")} disabled={disabled} />
            </div>
          )}
        </div>
      ))}
      {rules.length < MAX_BONUS_RULES && (
        <Button variant="secondary" className="self-start" onClick={() => onChange([...rules, NEW_RULE])} disabled={disabled}>
          {t("bonus.add")}
        </Button>
      )}
    </div>
  );
}
