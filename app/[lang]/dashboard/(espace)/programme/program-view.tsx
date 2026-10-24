"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input, Skeleton, Slider, Switch } from "@/components/ui";
import { designAssetUrls } from "@/lib/card-design/banner";
import type { CardDesign } from "@/lib/card-design/schema";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { changedFields, hasFeature, type BonusRule, type Program } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { rangeError } from "@/lib/client/validation";
import { useT } from "@/lib/i18n/client";
import type { Translator } from "@/lib/i18n/translator";
import { useDashboard } from "../dashboard-context";
import { BonusRulesEditor, bonusRulesIssue } from "./bonus-rules";
import { CardPreviews } from "./card-previews";
import { DesignEditor } from "./design-editor";

export function ProgramView() {
  const t = useT("editor");
  const { onAuthError } = useDashboard();
  const program = useApiData<Program>("/api/v1/dashboard/program", onAuthError);
  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">{t("program.title")}</h1>
        <p className="mt-1 text-muted">{t("program.subtitle")}</p>
      </div>
      {program.error ? (
        <Alert>{errorText(program.error)}</Alert>
      ) : !program.data ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]" aria-hidden>
          <Skeleton className="h-[36rem] w-full rounded-2xl" />
          <Skeleton className="h-[30rem] w-full rounded-[22px]" />
        </div>
      ) : (
        <ProgramForm program={program.data} onSaved={program.setData} />
      )}
    </>
  );
}

type Draft = {
  name: string;
  rewardLabel: string;
  goal: number;
  welcomeStamps: number;
  referralEnabled: boolean;
  referralBonus: number;
  askAmount: boolean;
  cooldownMinutes: number;
  maxPerDay: number;
  pointsPerUnit: string;
  // Le design et les règles bonus sont enregistrés en entier : le serveur remplace l'objet.
  design: CardDesign;
  bonusRules: BonusRule[];
};

function toDraft(program: Program): Draft {
  return {
    name: program.name,
    rewardLabel: program.rewardLabel,
    goal: program.goal,
    welcomeStamps: program.welcomeStamps,
    referralEnabled: program.referralEnabled,
    referralBonus: program.referralBonus,
    askAmount: program.askAmount,
    cooldownMinutes: program.cooldownMinutes,
    maxPerDay: program.maxPerDay,
    pointsPerUnit: program.pointsPerUnit,
    design: program.design,
    bonusRules: program.bonusRules,
  };
}

// Mêmes limites que le serveur (schéma Zod de PATCH /program), vérifiées pendant la saisie.
function draftIssues(draft: Draft, t: Translator<"editor">, common: Translator<"common">): Partial<Record<keyof Draft, string>> {
  const issues: Partial<Record<keyof Draft, string>> = {};
  const text = (value: string) => (value.trim().length < 2 ? t("program.min2") : null);
  const set = (key: keyof Draft, issue: string | null) => {
    if (issue) issues[key] = issue;
  };
  set("name", text(draft.name));
  set("rewardLabel", text(draft.rewardLabel));
  set("goal", rangeError(draft.goal, 2, 1000, common));
  set("welcomeStamps", rangeError(draft.welcomeStamps, 0, 10, common));
  set("referralBonus", rangeError(draft.referralBonus, 1, 100, common));
  set("cooldownMinutes", rangeError(draft.cooldownMinutes, 0, 1440, common));
  set("maxPerDay", rangeError(draft.maxPerDay, 1, 50, common));
  set("pointsPerUnit", /^\d{1,4}(\.\d{1,2})?$/.test(draft.pointsPerUnit) ? null : t("program.pointsFormat"));
  set("bonusRules", bonusRulesIssue(draft.bonusRules, t));
  return issues;
}

// Solde montré dans l'aperçu au départ : une carte à moitié remplie.
const initialPreviewBalance = (goal: number) => Math.max(1, Math.floor(goal / 2) - (goal > 3 ? 1 : 0));

function ProgramForm({ program, onSaved }: { program: Program; onSaved: (program: Program) => void }) {
  const t = useT("editor");
  const common = useT("common");
  const dashboard = useT("dashboard");
  const { account, readOnly, onAuthError } = useDashboard();
  // Options de l'offre Pro : activables seulement avec elle, toujours désactivables.
  const referralAllowed = hasFeature(account, "referral");
  const revenueAllowed = hasFeature(account, "revenue");
  const [saved, setSaved] = useState(() => toDraft(program));
  const [draft, setDraft] = useState(saved);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewBalance, setPreviewBalance] = useState(() => initialPreviewBalance(program.goal));
  const changes = changedFields(saved, draft);
  const dirty = Object.keys(changes).length > 0;
  const issues = draftIssues(draft, t, common);
  const valid = Object.keys(issues).length === 0;
  const stamps = program.type === "stamps";
  const goal = Math.min(1000, Math.max(2, draft.goal));
  const balance = Math.min(previewBalance, goal);

  // Modifications non enregistrées : le navigateur demande confirmation avant de quitter la page.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
    setNotice(null);
    setError(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || !dirty) return;
    setLoading(true);
    setError(null);
    try {
      const updated = await api<Program>("/api/v1/dashboard/program", { method: "PATCH", body: changes });
      const next = toDraft(updated);
      setSaved(next);
      setDraft(next);
      onSaved(updated);
      setNotice(
        changes.goal !== undefined
          ? t("program.savedGoal")
          : t("program.saved"),
      );
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  const number = (value: string) => (value === "" ? 0 : Number(value.replace(/\D/g, "")));
  const issue = (key: keyof Draft) => error?.fieldMessage(key) ?? issues[key];
  const fieldErrors = error?.details.fields ?? [];
  const urls = designAssetUrls(draft.design, account.merchant.slug);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <aside className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-6 lg:order-last lg:self-start">
        <p className="px-1 text-sm font-semibold text-muted">{t("program.livePreview")}</p>
        <CardPreviews
          design={draft.design}
          merchantName={account.merchant.name}
          programName={draft.name || dashboard("defaults.programName")}
          rewardLabel={draft.rewardLabel || t("program.rewardFallback")}
          logoUrl={urls.logoUrl ?? account.merchant.logoUrl}
          bannerUrl={urls.bannerUrl}
          backdropUrl={urls.backdropUrl}
          state={{ type: program.type, balance, goal }}
          firstName={t("program.sampleFirstName")}
        />
        <Slider
          label={stamps ? t("program.previewStamps") : t("program.previewPoints")}
          valueLabel={`${balance} / ${goal}`}
          min={0}
          max={goal}
          step={1}
          value={balance}
          onChange={(e) => setPreviewBalance(Number(e.target.value))}
        />
      </aside>

      <form onSubmit={submit} className="flex min-w-0 flex-col gap-6" noValidate>
        <Card className="flex flex-col gap-5">
          <div>
            <h2 className="text-xl font-semibold">{t("program.appearance")}</h2>
            <p className="text-sm text-muted">{t("program.appearanceHint")}</p>
          </div>
          <DesignEditor
            design={draft.design}
            onChange={(design) => set("design", design)}
            type={program.type}
            goal={goal}
            slug={account.merchant.slug}
            readOnly={readOnly}
            previewState={{ type: program.type, balance, goal }}
          />
        </Card>

        <Card className="flex flex-col gap-5">
          <h2 className="text-xl font-semibold">{t("program.rules")}</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={t("program.programName")} hint={t("program.programNameHint")} error={issue("name")}>
              <Input value={draft.name} onChange={(e) => set("name", e.target.value)} invalid={Boolean(issue("name"))} maxLength={60} disabled={readOnly} />
            </Field>
            <Field label={t("program.reward")} error={issue("rewardLabel")}>
              <Input value={draft.rewardLabel} onChange={(e) => set("rewardLabel", e.target.value)} invalid={Boolean(issue("rewardLabel"))} maxLength={60} disabled={readOnly} />
            </Field>
            <Field
              label={stamps ? t("program.goalStamps") : t("program.goalPoints")}
              hint={t("program.goalHint")}
              error={issue("goal")}
            >
              <Input value={String(draft.goal)} onChange={(e) => set("goal", number(e.target.value))} invalid={Boolean(issue("goal"))} inputMode="numeric" className="tabular-nums" disabled={readOnly} />
            </Field>
            <Field label={stamps ? t("program.welcomeStamps") : t("program.welcomePoints")} error={issue("welcomeStamps")}>
              <Input
                value={String(draft.welcomeStamps)}
                onChange={(e) => set("welcomeStamps", number(e.target.value))}
                invalid={Boolean(issue("welcomeStamps"))}
                inputMode="numeric"
                className="tabular-nums"
                disabled={readOnly}
              />
            </Field>
            <Field label={t("program.cooldown")} hint={t("program.cooldownHint")} error={issue("cooldownMinutes")}>
              <Input
                value={String(draft.cooldownMinutes)}
                onChange={(e) => set("cooldownMinutes", number(e.target.value))}
                invalid={Boolean(issue("cooldownMinutes"))}
                inputMode="numeric"
                className="tabular-nums"
                disabled={readOnly}
              />
            </Field>
            <Field label={t("program.maxPerDay")} error={issue("maxPerDay")}>
              <Input
                value={String(draft.maxPerDay)}
                onChange={(e) => set("maxPerDay", number(e.target.value))}
                invalid={Boolean(issue("maxPerDay"))}
                inputMode="numeric"
                className="tabular-nums"
                disabled={readOnly}
              />
            </Field>
            {!stamps && (
              <Field label={t("program.pointsPerEuro")} error={issue("pointsPerUnit")}>
                <Input
                  value={draft.pointsPerUnit}
                  onChange={(e) => set("pointsPerUnit", e.target.value.replace(",", "."))}
                  invalid={Boolean(issue("pointsPerUnit"))}
                  inputMode="decimal"
                  className="tabular-nums"
                  disabled={readOnly}
                />
              </Field>
            )}
          </div>
          <p className="text-xs text-muted">{stamps ? t("program.typeStamps") : t("program.typePoints")}</p>
        </Card>

        {/* Options du commerçant : coupées par défaut, rien ne change pour ses clients tant qu'elles le sont. */}
        <Card className="flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-semibold">{t("options.title")}</h2>
            <p className="text-sm text-muted">{t("options.intro")}</p>
          </div>
          <div className="flex flex-col gap-3 divide-y divide-line">
            <div className="flex flex-col gap-3">
              <Switch
                label={t("options.referral")}
                hint={referralAllowed ? t("options.referralHint") : t("options.proOnly")}
                checked={draft.referralEnabled}
                onChange={(on) => set("referralEnabled", on)}
                disabled={readOnly || (!referralAllowed && !draft.referralEnabled)}
              />
              {draft.referralEnabled && (
                <Field label={stamps ? t("program.referralStamps") : t("program.referralPoints")} hint={t("program.referralHint")} error={issue("referralBonus")}>
                  <Input
                    value={String(draft.referralBonus)}
                    onChange={(e) => set("referralBonus", number(e.target.value))}
                    invalid={Boolean(issue("referralBonus"))}
                    inputMode="numeric"
                    className="tabular-nums sm:max-w-40"
                    disabled={readOnly}
                  />
                </Field>
              )}
            </div>
            <div className="pt-3">
              {stamps ? (
                <Switch
                  label={t("options.amount")}
                  hint={revenueAllowed ? t("options.amountHint") : t("options.proOnly")}
                  checked={draft.askAmount}
                  onChange={(on) => set("askAmount", on)}
                  disabled={readOnly || (!revenueAllowed && !draft.askAmount)}
                />
              ) : (
                <p className="text-sm">
                  <span className="block font-medium">{t("options.amount")}</span>
                  <span className="text-muted">{t("options.amountPoints")}</span>
                </p>
              )}
            </div>
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-semibold">{t("bonus.title")}</h2>
            <p className="text-sm text-muted">{t(stamps ? "bonus.introStamps" : "bonus.introPoints")}</p>
          </div>
          <BonusRulesEditor rules={draft.bonusRules} onChange={(rules) => set("bonusRules", rules)} type={program.type} disabled={readOnly} />
          {issue("bonusRules") && <p className="text-sm text-danger">{issue("bonusRules")}</p>}
        </Card>

        {error && fieldErrors.length === 0 && <Alert>{errorText(error)}</Alert>}
        {fieldErrors.length > 0 && !fieldErrors.some((f) => f.path in draft && f.path !== "design") && <Alert>{fieldErrors.map((f) => f.message).join(" ")}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}

        {/* Barre d'enregistrement : reste visible en bas de l'écran tant qu'il y a des modifications. */}
        <div
          className={`material-bar sticky bottom-3 z-20 flex flex-wrap items-center gap-3 rounded-2xl p-3 shadow-[var(--elevation-raised)] ${dirty || loading ? "animate-fade-up" : "hidden"}`}
          aria-hidden={!dirty && !loading}
        >
          <p className="min-w-0 flex-1 px-1 text-sm font-medium">{valid ? t("program.unsaved") : t("program.fixErrors")}</p>
          <Button variant="ghost" onClick={() => setDraft(saved)} disabled={loading}>
            {dashboard("actions.cancel")}
          </Button>
          <Button type="submit" loading={loading} disabled={readOnly || !dirty || !valid}>
            {dashboard("actions.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
