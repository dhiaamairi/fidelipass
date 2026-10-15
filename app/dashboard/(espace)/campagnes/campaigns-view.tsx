"use client";

import { useState, type FormEvent } from "react";
import { CheckCircleIcon, MegaphoneIcon } from "@/components/icons";
import { Alert, Badge, Button, Card, Field, Input, Skeleton, TextArea } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import {
  formatDate,
  formatDateTime,
  hasFeature,
  SEGMENT_OPTIONS,
  walletConfigured,
  type CampaignOverview,
  type CampaignSummary,
  type Segment,
} from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { fillMessage } from "@/lib/messaging/tokens";
import { Chips } from "../programme/editor-parts";
import { useDashboard } from "../dashboard-context";
import { LockScreenPreview, TokenButtons, useTokenInsert } from "../message-parts";
import { ProNotice } from "../pro-notice";

const SEGMENT_NAMES: Record<string, string> = {
  all: "Tous les clients",
  new: "Nouveaux clients",
  loyal: "Clients fidèles",
  near_reward: "Proches d'une récompense",
  reward_ready: "Récompense à prendre",
  at_risk: "Clients à risque",
  lapsed: "Clients perdus de vue",
  birthday: "Anniversaires du jour",
};

// Relance automatique : « absents_45j » → « Absents depuis 45 jours ».
function segmentName(segment: string): string {
  const absent = /^absents_(\d+)j$/.exec(segment);
  return absent ? `Absents depuis ${absent[1]} jours` : (SEGMENT_NAMES[segment] ?? segment);
}

const KIND_NAMES: Record<string, string> = { broadcast: "Campagne", winback: "Relance automatique", birthday: "Anniversaire" };

// Idées prêtes à adapter : le patron part d'un texte qui marche plutôt que d'une page blanche.
const IDEAS = [
  { label: "Double tampon", header: "Double tampon ce week-end", body: "{prenom}, samedi et dimanche, chaque passage compte double sur votre carte ({solde})." },
  { label: "Nouveauté", header: "Nouveau chez nous", body: "Venez découvrir notre nouveauté cette semaine : on vous attend !" },
  { label: "Rappel récompense", header: "Votre récompense vous attend", body: "Plus que {reste} avant : {recompense}. On vous attend !" },
  { label: "Fermeture", header: "Fermeture exceptionnelle", body: "Nous serons fermés lundi. Merci de votre fidélité, à très vite !" },
];

const HEADER_MAX = 40;
const BODY_MAX = 160;

// Exemple pour l'aperçu : {prenom}, {solde}… sont remplis carte par carte à l'envoi.
const EXAMPLE = { firstName: "Léa", reward: "votre récompense", type: "stamps", balance: 4, goal: 10 } as const;

export function CampaignsView() {
  const { account, onAuthError } = useDashboard();
  const overview = useApiData<CampaignOverview>("/api/v1/dashboard/campaigns", onAuthError);
  const pro = hasFeature(account, "campaigns");

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">Campagnes</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Un message sur la carte de vos clients : il s&apos;affiche sur l&apos;écran verrouillé de l&apos;iPhone et en notification sur Android. Gratuit, sans
          SMS. Deux campagnes par semaine au plus, pour ne jamais lasser vos clients.
        </p>
      </div>
      {!pro && (
        <ProNotice title="Campagnes : offre Pro">
          Un message à vos clients fidèles, à ceux qui n&apos;étaient pas venus depuis longtemps ou à tous : idéal pour une nouveauté ou une journée creuse.
        </ProNotice>
      )}
      {overview.error ? (
        <Alert>{errorText(overview.error)}</Alert>
      ) : !overview.data ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]" aria-hidden>
          <Skeleton className="h-96 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : (
        <>
          <Composer overview={overview.data} onSent={overview.reload} locked={!pro} />
          <History overview={overview.data} />
        </>
      )}
    </>
  );
}

function Composer({ overview, onSent, locked }: { overview: CampaignOverview; onSent: () => void; locked: boolean }) {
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
  const blocked = readOnly || locked || left === 0;
  const { ref: bodyRef, insert: insertToken } = useTokenInsert(body, setBody, BODY_MAX);
  const ctx = { ...EXAMPLE, merchant: account.merchant.name };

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
              options={SEGMENT_OPTIONS.map((s) => ({ id: s.id, label: `${s.label} · ${overview.audience[s.id] ?? 0}` }))}
              value={segment}
              onChange={(next) => {
                setSegment(next);
                setConfirming(false);
              }}
              wrap
            />
            <p className="text-sm text-muted">
              {SEGMENT_OPTIONS.find((s) => s.id === segment)?.hint} Seuls les clients qui ont accepté de recevoir vos offres sont comptés.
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
            <Field label="Message" hint={`${body.length} / ${BODY_MAX} · Le prénom, le solde… sont remplis pour chaque client.`}>
              <TextArea
                ref={bodyRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={BODY_MAX}
                rows={3}
                placeholder="Samedi et dimanche, chaque passage compte double."
                disabled={blocked}
              />
            </Field>
            <TokenButtons onInsert={insertToken} disabled={blocked} />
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
        <LockScreenPreview merchant={account.merchant.name} header={fillMessage(header, ctx)} body={fillMessage(body, ctx)} />
        {!walletConfigured(account) && (
          <p className="rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">
            Apple et Google Wallet ne sont pas encore branchés sur ce serveur : le message s&apos;affiche sur la carte web de vos clients, sans notification.
          </p>
        )}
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
          {formatDate(campaign.createdAt)} · {segmentName(campaign.segment)} · {campaign.recipients} destinataire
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
