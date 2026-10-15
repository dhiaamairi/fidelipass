"use client";

import { useState, type FormEvent } from "react";
import { Alert, Badge, Button, Card, Field, Input, Select, Skeleton, Switch, TextArea } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { hasFeature, walletConfigured, type AutomationKind, type Automations, type AutomationsResponse, type Program } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { AUTOMATION_KINDS, BODY_MAX, DEFAULT_AUTOMATIONS, HEADER_MAX, MARKETING_AUTOMATIONS, WINBACK_DAYS } from "@/lib/automations/settings";
import { fillMessage, type MessageContext } from "@/lib/messaging/tokens";
import { useDashboard } from "../dashboard-context";
import { LockScreenPreview, TokenButtons, useTokenInsert } from "../message-parts";
import { ProBadge, ProNotice } from "../pro-notice";

// Quand chaque message part, en une phrase (dossier initial §17).
const INFO: Record<AutomationKind, { title: string; when: string }> = {
  welcome: { title: "Bienvenue", when: "À l'inscription, sur la carte du nouveau client." },
  near_reward: { title: "Presque là", when: "Quand il ne reste qu'un tampon avant la récompense (programme à points : 10 % de l'objectif)." },
  reward: { title: "Récompense disponible", when: "Au passage qui débloque la récompense." },
  birthday: { title: "Anniversaire", when: "Le jour de l'anniversaire du client, à 9 h, une fois par an." },
  winback: { title: "Relance des absents", when: "Chaque jour à 10 h, aux clients qui ne sont pas venus depuis le délai choisi, une fois par absence." },
};

export function AutomationsView() {
  const { account, onAuthError } = useDashboard();
  const automations = useApiData<AutomationsResponse>("/api/v1/dashboard/automations", onAuthError);
  const program = useApiData<Program>("/api/v1/dashboard/program", onAuthError);
  const pro = hasFeature(account, "automations");
  const data = automations.data;
  const programData = program.data;

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">Automatisations</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Des messages qui partent tout seuls, au bon moment, sur la carte de vos clients. Gratuits, sans SMS. Coupez ceux que vous ne voulez pas et écrivez
          les vôtres.
        </p>
      </div>
      {!pro && (
        <ProNotice title="« Presque là », anniversaire et relance : offre Pro">
          Les messages de bienvenue et de récompense sont compris dans votre offre. Les trois autres font revenir vos clients sans que vous y pensiez.
        </ProNotice>
      )}
      {automations.error || program.error ? (
        <Alert>{errorText(automations.error ?? program.error)}</Alert>
      ) : !data || !programData ? (
        <div className="flex flex-col gap-4" aria-hidden>
          {AUTOMATION_KINDS.map((kind) => (
            <Skeleton key={kind} className="h-56 w-full rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {AUTOMATION_KINDS.map((kind) => (
            <AutomationCard
              key={kind}
              kind={kind}
              saved={data.settings}
              locked={data.locked.includes(kind)}
              program={programData}
              onSaved={(settings) => automations.setData({ ...data, settings })}
            />
          ))}
        </div>
      )}
    </>
  );
}

// Exemple réaliste pour l'aperçu : un client qui vient de déclencher ce message.
function example(kind: AutomationKind, merchant: string, program: Program): MessageContext {
  const balance = { welcome: program.welcomeStamps, near_reward: program.goal - 1, reward: program.goal, birthday: 4, winback: 4 }[kind];
  return { firstName: "Léa", merchant, reward: program.rewardLabel, type: program.type, balance: Math.max(0, Math.min(balance, program.goal)), goal: program.goal };
}

function AutomationCard({
  kind,
  saved,
  locked,
  program,
  onSaved,
}: {
  kind: AutomationKind;
  saved: Automations;
  locked: boolean;
  program: Program;
  onSaved: (settings: Automations) => void;
}) {
  const { account, readOnly, onAuthError } = useDashboard();
  const current = saved[kind];
  const [enabled, setEnabled] = useState(current.enabled);
  const [header, setHeader] = useState(current.header);
  const [body, setBody] = useState(current.body);
  const [days, setDays] = useState<number>(kind === "winback" ? saved.winback.days : 30);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [done, setDone] = useState(false);
  const { ref: bodyRef, insert: insertToken } = useTokenInsert(body, setBody, BODY_MAX);

  const disabled = locked || readOnly;
  const dirty =
    enabled !== current.enabled || header.trim() !== current.header || body.trim() !== current.body || (kind === "winback" && days !== saved.winback.days);
  const valid = header.trim().length >= 2 && body.trim().length >= 2;
  const ctx = example(kind, account.merchant.name, program);
  const defaults = DEFAULT_AUTOMATIONS[kind];
  const isDefaultText = header.trim() === defaults.header && body.trim() === defaults.body;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!dirty || !valid || disabled) return;
    setLoading(true);
    setError(null);
    setDone(false);
    const next = { enabled, header: header.trim(), body: body.trim(), ...(kind === "winback" ? { days } : {}) };
    try {
      onSaved(await api<Automations>("/api/v1/dashboard/automations", { method: "PATCH", body: { [kind]: next } }));
      setHeader(next.header);
      setBody(next.body);
      setDone(true);
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className={`flex flex-col gap-4 ${locked ? "opacity-80" : ""}`}>
      <form onSubmit={save} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]" noValidate aria-label={INFO[kind].title}>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold">{INFO[kind].title}</h2>
              {locked && <ProBadge />}
              {MARKETING_AUTOMATIONS.includes(kind) && <Badge>Clients qui acceptent vos offres</Badge>}
            </div>
            <p className="text-sm text-muted">{INFO[kind].when}</p>
            <ServiceNotice kind={kind} />
          </div>
          <Switch
            label={enabled ? "Activé" : "Coupé"}
            hint={enabled ? "Le message part automatiquement." : "Aucun message n'est envoyé."}
            checked={enabled && !locked}
            onChange={(next) => {
              setEnabled(next);
              setDone(false);
            }}
            disabled={disabled}
          />
          {kind === "winback" && (
            <Field label="Absents depuis">
              <Select value={days} onChange={(e) => setDays(Number(e.target.value))} disabled={disabled}>
                {WINBACK_DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d} jours
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Titre" hint={`${header.length} / ${HEADER_MAX}`}>
            <Input value={header} onChange={(e) => setHeader(e.target.value)} maxLength={HEADER_MAX} disabled={disabled} />
          </Field>
          <Field label="Message" hint={`${body.length} / ${BODY_MAX}`}>
            <TextArea ref={bodyRef} value={body} onChange={(e) => setBody(e.target.value)} maxLength={BODY_MAX} rows={2} disabled={disabled} />
          </Field>
          <TokenButtons onInsert={insertToken} disabled={disabled} />
          {error && <Alert>{errorText(error)}</Alert>}
          {done && !dirty && <Alert tone="success">Enregistré.</Alert>}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" loading={loading} disabled={!dirty || !valid || disabled}>
              Enregistrer
            </Button>
            {!isDefaultText && (
              <Button
                variant="ghost"
                disabled={disabled}
                onClick={() => {
                  setHeader(defaults.header);
                  setBody(defaults.body);
                }}
              >
                Texte d&apos;origine
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <p className="px-1 text-sm font-semibold text-muted">Aperçu</p>
          <LockScreenPreview compact merchant={account.merchant.name} header={fillMessage(header, ctx)} body={fillMessage(body, ctx)} />
          <p className="px-1 text-xs text-muted">Exemple avec Léa ; chaque client voit son prénom et son solde.</p>
        </div>
      </form>
    </Card>
  );
}

// Ce qui manque sur ce serveur pour que le message parte vraiment (voir Réglages, Services).
function ServiceNotice({ kind }: { kind: AutomationKind }) {
  const { account } = useDashboard();
  if ((kind === "birthday" || kind === "winback") && !account.integrations.scheduler) {
    return (
      <p className="mt-2 rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">
        Ne part pas encore : les tâches planifiées ne sont pas branchées sur ce serveur (Réglages, Services de la plateforme).
      </p>
    );
  }
  if (!walletConfigured(account)) {
    return (
      <p className="mt-2 rounded-xl bg-fill px-3 py-2 text-sm text-muted">
        Apple et Google Wallet ne sont pas encore branchés : le message s&apos;affiche sur la carte web du client, sans notification.
      </p>
    );
  }
  return null;
}
