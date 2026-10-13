"use client";

import { useState, type FormEvent } from "react";
import { BellIcon, CheckCircleIcon, MegaphoneIcon } from "@/components/icons";
import { Alert, Badge, Button, Card, Field, Input, Skeleton, TextArea } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { formatDate, formatDateTime, type CampaignOverview, type CampaignSummary, type Segment } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { Chips } from "../programme/editor-parts";
import { useDashboard } from "../dashboard-context";

const SEGMENTS: { id: Segment; label: string; hint: string }[] = [
  { id: "all", label: "Tous", hint: "Tous les clients qui acceptent vos offres." },
  { id: "new", label: "Nouveaux", hint: "Inscrits depuis moins de 30 jours." },
  { id: "loyal", label: "Fidèles", hint: "Venus au moins 3 jours différents ces 90 derniers jours." },
  { id: "near_reward", label: "Presque une récompense", hint: "Il leur manque peu de tampons : un petit coup de pouce." },
  { id: "reward_ready", label: "Récompense à prendre", hint: "Leur récompense les attend : rappelez-la-leur." },
  { id: "at_risk", label: "À risque", hint: "Pas venus depuis 30 jours : donnez-leur une raison de revenir." },
];

const SEGMENT_NAMES: Record<string, string> = {
  all: "Tous les clients",
  new: "Nouveaux clients",
  loyal: "Clients fidèles",
  near_reward: "Proches d'une récompense",
  reward_ready: "Récompense à prendre",
  at_risk: "Clients à risque",
  absents_30j: "Absents depuis 30 jours",
  birthday: "Anniversaires du jour",
};

const KIND_NAMES: Record<string, string> = { broadcast: "Campagne", winback: "Relance automatique", birthday: "Anniversaire" };

// Idées prêtes à adapter : le patron part d'un texte qui marche plutôt que d'une page blanche.
const IDEAS = [
  { label: "Double tampon", header: "Double tampon ce week-end", body: "Samedi et dimanche, chaque passage compte double sur votre carte ({balance} / {goal})." },
  { label: "Nouveauté", header: "Nouveau chez nous", body: "Venez découvrir notre nouveauté cette semaine : on vous attend !" },
  { label: "Rappel récompense", header: "Votre récompense vous attend", body: "Plus que quelques passages : votre carte en est à {balance} / {goal}." },
  { label: "Fermeture", header: "Fermeture exceptionnelle", body: "Nous serons fermés lundi. Merci de votre fidélité, à très vite !" },
];

const HEADER_MAX = 40;
const BODY_MAX = 160;

// Exemple de solde pour l'aperçu : {balance} et {goal} sont remplis carte par carte à l'envoi.
const preview = (text: string) => text.replaceAll("{balance}", "4").replaceAll("{goal}", "10");

export function CampaignsView() {
  const { onAuthError } = useDashboard();
  const overview = useApiData<CampaignOverview>("/api/v1/dashboard/campaigns", onAuthError);

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">Campagnes</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Un message sur la carte de vos clients : il s&apos;affiche sur l&apos;écran verrouillé de l&apos;iPhone et en notification sur Android. Gratuit, sans
          SMS. Deux campagnes par semaine au plus, pour ne jamais lasser vos clients.
        </p>
      </div>
      {overview.error ? (
        <Alert>{errorText(overview.error)}</Alert>
      ) : !overview.data ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]" aria-hidden>
          <Skeleton className="h-96 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : (
        <>
          <Composer overview={overview.data} onSent={overview.reload} />
          <History overview={overview.data} />
        </>
      )}
    </>
  );
}

function Composer({ overview, onSent }: { overview: CampaignOverview; onSent: () => void }) {
  const { account, readOnly, onAuthError } = useDashboard();
  const [segment, setSegment] = useState<Segment>("all");
  const [header, setHeader] = useState("");
  const [body, setBody] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [sent, setSent] = useState<number | null>(null);

  const left = Math.max(0, overview.quota.limit - overview.quota.used);
  const recipients = overview.audience[segment] ?? 0;
  const valid = header.trim().length >= 2 && body.trim().length >= 2;
  const blocked = readOnly || left === 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || blocked || recipients === 0) return;
    if (!confirming) return setConfirming(true);
    setLoading(true);
    setError(null);
    try {
      const result = await api<{ recipients: number }>("/api/v1/dashboard/campaigns", { method: "POST", body: { segment, header: header.trim(), body: body.trim() } });
      setSent(result.recipients);
      setHeader("");
      setBody("");
      setConfirming(false);
      onSent();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
      setConfirming(false);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Card className="flex flex-col gap-5">
        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">À qui ?</h2>
            <Chips
              label="Groupe de clients"
              options={SEGMENTS.map((s) => ({ id: s.id, label: `${s.label} · ${overview.audience[s.id] ?? 0}` }))}
              value={segment}
              onChange={(next) => {
                setSegment(next);
                setConfirming(false);
              }}
              wrap
            />
            <p className="text-sm text-muted">
              {SEGMENTS.find((s) => s.id === segment)?.hint} Seuls les clients qui ont accepté de recevoir vos offres sont comptés.
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">Votre message</h2>
              <div className="flex flex-wrap gap-1.5" aria-label="Idées de messages">
                {IDEAS.map((idea) => (
                  <button
                    key={idea.label}
                    type="button"
                    disabled={blocked}
                    onClick={() => {
                      setHeader(idea.header);
                      setBody(idea.body);
                      setConfirming(false);
                    }}
                    className="h-8 rounded-full bg-fill px-3 text-sm font-medium text-ink transition-colors duration-150 hover:bg-fill-strong disabled:opacity-50"
                  >
                    {idea.label}
                  </button>
                ))}
              </div>
            </div>
            <Field label="Titre" hint={`${header.length} / ${HEADER_MAX}`}>
              <Input value={header} onChange={(e) => setHeader(e.target.value)} maxLength={HEADER_MAX} placeholder="Double tampon ce week-end" disabled={blocked} />
            </Field>
            <Field label="Message" hint={`${body.length} / ${BODY_MAX} · {balance} et {goal} affichent le solde de chaque client, par exemple « 4 / 10 ».`}>
              <TextArea value={body} onChange={(e) => setBody(e.target.value)} maxLength={BODY_MAX} rows={3} placeholder="Samedi et dimanche, chaque passage compte double." disabled={blocked} />
            </Field>
          </section>

          {error && <Alert>{errorText(error)}</Alert>}
          {sent !== null && (
            <Alert tone="success">
              Campagne envoyée à {sent} client{sent > 1 ? "s" : ""}. Les cartes reçoivent le message dans les minutes qui viennent.
            </Alert>
          )}
          {confirming && (
            <Alert tone="warning">
              Envoyer maintenant à {recipients} client{recipients > 1 ? "s" : ""} ? Un message envoyé ne peut pas être retiré.
            </Alert>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" loading={loading} disabled={!valid || blocked || recipients === 0}>
              {confirming ? "Oui, envoyer" : `Envoyer à ${recipients} client${recipients > 1 ? "s" : ""}`}
            </Button>
            {confirming && (
              <Button variant="ghost" onClick={() => setConfirming(false)} disabled={loading}>
                Annuler
              </Button>
            )}
            <p className="text-sm text-muted">
              {left > 0
                ? `Encore ${left} campagne${left > 1 ? "s" : ""} possible${left > 1 ? "s" : ""} cette semaine.`
                : `Deux campagnes déjà envoyées : prochaine possible le ${formatDateTime(overview.quota.nextSlotAt)}.`}
            </p>
          </div>
        </form>
      </Card>

      <aside className="flex flex-col gap-3 lg:sticky lg:top-6" aria-label="Aperçu">
        <p className="px-1 text-sm font-semibold text-muted">Aperçu sur l&apos;écran verrouillé</p>
        <div className="rounded-[28px] bg-[linear-gradient(160deg,#1f2a44,#6b4c7a)] p-4 shadow-[var(--elevation-raised)]">
          <p className="pt-2 pb-5 text-center text-5xl font-light text-white/90 tabular-nums">9:41</p>
          <div className="material-bar flex gap-3 rounded-2xl p-3 text-ink">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/80 text-brand">
              <BellIcon className="size-5" />
            </span>
            <div className="min-w-0 text-sm">
              <p className="flex justify-between gap-2 text-xs text-muted">
                <span className="truncate font-medium">{account.merchant.name}</span>
                <span>maintenant</span>
              </p>
              <p className="font-semibold">{preview(header) || "Titre de votre message"}</p>
              <p className="text-ink/80">{preview(body) || "Votre message s'affiche ici."}</p>
            </div>
          </div>
        </div>
        <p className="px-1 text-xs text-muted">
          Sur iPhone, le message reste aussi au dos de la carte (« Actualité »). Sur Android, Google limite le nombre de notifications par carte et par
          jour : les envois en trop partent le lendemain.
        </p>
      </aside>
    </div>
  );
}

function History({ overview }: { overview: CampaignOverview }) {
  if (overview.campaigns.length === 0) {
    return (
      <Card className="flex items-center gap-3 text-muted">
        <MegaphoneIcon className="size-6 shrink-0" />
        Aucun message envoyé pour l&apos;instant. Les relances automatiques (30 jours d&apos;absence) et les anniversaires apparaîtront aussi ici.
      </Card>
    );
  }
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">Messages envoyés</h2>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {overview.campaigns.map((campaign) => (
            <CampaignRow key={campaign.id} campaign={campaign} returnDays={overview.returnDays} />
          ))}
        </ul>
      </Card>
    </section>
  );
}

function CampaignRow({ campaign, returnDays }: { campaign: CampaignSummary; returnDays: number }) {
  const rate = campaign.recipients > 0 ? Math.round((campaign.returned / campaign.recipients) * 100) : 0;
  return (
    <li className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {campaign.header}
          <Badge>{KIND_NAMES[campaign.kind] ?? campaign.kind}</Badge>
        </p>
        <p className="text-sm text-ink/80">{campaign.body}</p>
        <p className="mt-1 text-xs text-muted">
          {formatDate(campaign.createdAt)} · {SEGMENT_NAMES[campaign.segment] ?? campaign.segment} · {campaign.recipients} destinataire
          {campaign.recipients > 1 ? "s" : ""}
        </p>
      </div>
      <p className="flex shrink-0 items-center gap-1.5 text-sm font-medium">
        <CheckCircleIcon className="size-4 text-success" />
        {campaign.returned} revenu{campaign.returned > 1 ? "s" : ""} en {returnDays} jours
        {campaign.recipients > 0 && <span className="text-muted">({rate} %)</span>}
      </p>
    </li>
  );
}
