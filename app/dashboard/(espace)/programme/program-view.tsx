"use client";

import { useState, type FormEvent } from "react";
import { LoyaltyCard } from "@/components/loyalty-card";
import { Alert, Button, Card, Field, Input, PageSpinner } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { cardColors } from "@/lib/client/card";
import { changedFields, type Program } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useDashboard } from "../dashboard-context";

export function ProgramView() {
  const { onAuthError } = useDashboard();
  const program = useApiData<Program>("/api/v1/dashboard/program", onAuthError);
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">Programme de fidélité</h1>
        <p className="text-muted">Règles du programme et apparence de la carte dans le Wallet de vos clients.</p>
      </div>
      {program.error ? (
        <Alert>{errorText(program.error)}</Alert>
      ) : !program.data ? (
        <PageSpinner />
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
  cooldownMinutes: number;
  maxPerDay: number;
  pointsPerUnit: string;
  design: { bg: string; fg: string; label: string; rulesText: string };
};

function toDraft(program: Program): Draft {
  const colors = cardColors(program.design);
  return {
    name: program.name,
    rewardLabel: program.rewardLabel,
    goal: program.goal,
    welcomeStamps: program.welcomeStamps,
    cooldownMinutes: program.cooldownMinutes,
    maxPerDay: program.maxPerDay,
    pointsPerUnit: program.pointsPerUnit,
    // Le design est enregistré en entier : le serveur remplace l'objet, il ne le fusionne pas.
    design: { ...colors, rulesText: program.design?.rulesText ?? "" },
  };
}

function ProgramForm({ program, onSaved }: { program: Program; onSaved: (program: Program) => void }) {
  const { account, readOnly, onAuthError } = useDashboard();
  const [saved, setSaved] = useState(() => toDraft(program));
  const [draft, setDraft] = useState(saved);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const changes = changedFields(saved, draft);
  const dirty = Object.keys(changes).length > 0;
  const stamps = program.type === "stamps";

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
    setNotice(null);
  }
  function setDesign(key: keyof Draft["design"], value: string) {
    setDraft((d) => ({ ...d, design: { ...d.design, [key]: value } }));
    setNotice(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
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
          ? "Enregistré. Le nouvel objectif s'applique aux nouvelles cartes ; les cartes en cours gardent le leur."
          : "Enregistré. Les cartes de vos clients se mettent à jour dans quelques minutes.",
      );
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  const number = (value: string) => (value === "" ? 0 : Number(value.replace(/\D/g, "")));
  const fieldErrors = error?.details.fields ?? [];
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <form onSubmit={submit} className="flex min-w-0 flex-col gap-6">
        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">Règles</h2>
          <Field label="Récompense" error={error?.fieldMessage("rewardLabel")}>
            <Input value={draft.rewardLabel} onChange={(e) => set("rewardLabel", e.target.value)} maxLength={60} disabled={readOnly} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={stamps ? "Tampons pour la récompense" : "Points pour la récompense"}
              hint="Nouvelles cartes seulement : les cartes en cours gardent leur objectif."
              error={error?.fieldMessage("goal")}
            >
              <Input value={String(draft.goal)} onChange={(e) => set("goal", number(e.target.value))} inputMode="numeric" disabled={readOnly} />
            </Field>
            <Field label={stamps ? "Tampons offerts à l'inscription" : "Points offerts à l'inscription"} error={error?.fieldMessage("welcomeStamps")}>
              <Input value={String(draft.welcomeStamps)} onChange={(e) => set("welcomeStamps", number(e.target.value))} inputMode="numeric" disabled={readOnly} />
            </Field>
            <Field label="Délai entre deux tampons (minutes)" hint="Évite les tampons en double. 0 = aucun délai." error={error?.fieldMessage("cooldownMinutes")}>
              <Input value={String(draft.cooldownMinutes)} onChange={(e) => set("cooldownMinutes", number(e.target.value))} inputMode="numeric" disabled={readOnly} />
            </Field>
            <Field label="Maximum par jour et par carte" error={error?.fieldMessage("maxPerDay")}>
              <Input value={String(draft.maxPerDay)} onChange={(e) => set("maxPerDay", number(e.target.value))} inputMode="numeric" disabled={readOnly} />
            </Field>
            {!stamps && (
              <Field label="Points par euro dépensé" error={error?.fieldMessage("pointsPerUnit")}>
                <Input value={draft.pointsPerUnit} onChange={(e) => set("pointsPerUnit", e.target.value.replace(",", "."))} inputMode="decimal" disabled={readOnly} />
              </Field>
            )}
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">Apparence de la carte</h2>
          <Field label="Nom du programme" error={error?.fieldMessage("name")}>
            <Input value={draft.name} onChange={(e) => set("name", e.target.value)} maxLength={60} disabled={readOnly} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <ColorField label="Fond" value={draft.design.bg} onChange={(v) => setDesign("bg", v)} disabled={readOnly} />
            <ColorField label="Texte" value={draft.design.fg} onChange={(v) => setDesign("fg", v)} disabled={readOnly} />
            <ColorField label="Libellés" value={draft.design.label} onChange={(v) => setDesign("label", v)} disabled={readOnly} />
          </div>
          <Field label="Conditions (au dos de la carte)" hint="Facultatif, 500 caractères maximum.">
            <textarea
              value={draft.design.rulesText}
              onChange={(e) => setDesign("rulesText", e.target.value)}
              maxLength={500}
              rows={3}
              disabled={readOnly}
              className="rounded-xl border border-line bg-surface px-4 py-3 text-base text-ink focus:border-brand"
            />
          </Field>
        </Card>

        {error && fieldErrors.length === 0 && <Alert>{errorText(error)}</Alert>}
        {fieldErrors.length > 0 && !fieldErrors.some((f) => f.path in draft) && <Alert>{fieldErrors.map((f) => f.message).join(" ")}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
        <div className="flex gap-3">
          <Button type="submit" size="lg" loading={loading} disabled={readOnly || !dirty}>
            Enregistrer
          </Button>
          {dirty && (
            <Button type="button" variant="ghost" onClick={() => setDraft(saved)}>
              Annuler les modifications
            </Button>
          )}
        </div>
      </form>

      <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-6 lg:self-start">
        <p className="text-sm font-semibold text-muted">Aperçu</p>
        <LoyaltyCard
          merchantName={account.merchant.name}
          logoUrl={account.merchant.logoUrl}
          type={program.type}
          rewardLabel={draft.rewardLabel || "Récompense"}
          balance={Math.min(3, draft.goal)}
          goal={Math.max(1, draft.goal)}
          design={draft.design}
          firstName="Camille"
        />
        <p className="text-xs text-muted">Type de programme : {stamps ? "tampons" : "points"} (non modifiable, pour ne pas fausser les cartes en cours).</p>
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange, disabled }: { label: string; value: string; onChange: (value: string) => void; disabled: boolean }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <span className="flex items-center gap-2 rounded-xl border border-line bg-surface px-2 py-1.5">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} disabled={disabled} className="size-8 cursor-pointer rounded border-0 bg-transparent" />
        <span className="font-mono text-sm text-muted">{value}</span>
      </span>
    </label>
  );
}
