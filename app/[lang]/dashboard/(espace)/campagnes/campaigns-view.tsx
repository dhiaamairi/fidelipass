"use client";

import { useState, type FormEvent } from "react";
import { CheckCircleIcon, MegaphoneIcon } from "@/components/icons";
import { Alert, Badge, Button, Card, Field, Input, Skeleton, TextArea } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import {
  formatDate,
  formatDateTime,
  hasFeature,
  segmentHint,
  segmentLabel,
  SEGMENTS,
  walletConfigured,
  type CampaignOverview,
  type CampaignSummary,
  type Segment,
} from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useT } from "@/lib/i18n/client";
import { formatNumber } from "@/lib/i18n/format";
import type { Translator } from "@/lib/i18n/translator";
import { fillMessage, localizeTokens } from "@/lib/messaging/tokens";
import { Chips } from "../programme/editor-parts";
import { useDashboard } from "../dashboard-context";
import { LockScreenPreview, TokenButtons, useTokenInsert, useUnits } from "../message-parts";
import { ProNotice } from "../pro-notice";

// Groupe d'un message envoyé : campaigns.segmentNames ; relance automatique « absents_45j » → « Absents depuis 45 jours ».
function segmentName(segment: string, t: Translator<"dashboard">): string {
  const absent = /^absents_(\d+)j$/.exec(segment);
  if (absent) return t("campaigns.absentFor", { count: Number(absent[1]) });
  return t.dynamic(`campaigns.segmentNames.${segment}`) ?? segment;
}

// Idées prêtes à adapter : le patron part d'un texte qui marche plutôt que d'une page blanche.
const IDEAS = ["double", "news", "reward", "closed"] as const;

const HEADER_MAX = 40;
const BODY_MAX = 160;

export function CampaignsView() {
  const t = useT("dashboard");
  const { account, onAuthError } = useDashboard();
  const overview = useApiData<CampaignOverview>("/api/v1/dashboard/campaigns", onAuthError);
  const pro = hasFeature(account, "campaigns");

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">{t("campaigns.title")}</h1>
        <p className="mt-1 max-w-2xl text-muted">{t("campaigns.intro")}</p>
      </div>
      {!pro && <ProNotice title={t("campaigns.proTitle")}>{t("campaigns.proText")}</ProNotice>}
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
  const t = useT("dashboard");
  const units = useUnits();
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
  // Exemple pour l'aperçu : {prenom}, {solde}… sont remplis carte par carte à l'envoi.
  const ctx = { firstName: "Léa", reward: t("campaigns.exampleReward"), type: "stamps", balance: 4, goal: 10, merchant: account.merchant.name } as const;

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
            <h2 className="text-lg font-semibold">{t("campaigns.who")}</h2>
            <Chips
              label={t("customers.segmentLabel")}
              options={SEGMENTS.map((id) => ({ id, label: `${segmentLabel(id, t)} · ${overview.audience[id] ?? 0}` }))}
              value={segment}
              onChange={(next) => {
                setSegment(next);
                setConfirming(false);
              }}
              wrap
            />
            <p className="text-sm text-muted">
              {segmentHint(segment, t)} {t("campaigns.consentOnly")}
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">{t("campaigns.yourMessage")}</h2>
              <div className="flex flex-wrap gap-1.5" aria-label={t("campaigns.ideasLabel")}>
                {IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    disabled={blocked}
                    onClick={() => {
                      setHeader(t(`campaigns.ideas.${idea}.header`));
                      setBody(localizeTokens(t(`campaigns.ideas.${idea}.body`), t.locale));
                      setConfirming(false);
                    }}
                    className="h-8 rounded-full bg-fill px-3 text-sm font-medium text-ink transition-colors duration-150 hover:bg-fill-strong disabled:opacity-50"
                  >
                    {t(`campaigns.ideas.${idea}.label`)}
                  </button>
                ))}
              </div>
            </div>
            <Field label={t("campaigns.header")} hint={`${header.length} / ${HEADER_MAX}`}>
              <Input value={header} onChange={(e) => setHeader(e.target.value)} maxLength={HEADER_MAX} placeholder={t("campaigns.headerPlaceholder")} disabled={blocked} />
            </Field>
            <Field label={t("campaigns.body")} hint={`${body.length} / ${BODY_MAX} · ${t("campaigns.bodyHint")}`}>
              <TextArea
                ref={bodyRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={BODY_MAX}
                rows={3}
                placeholder={t("campaigns.bodyPlaceholder")}
                disabled={blocked}
              />
            </Field>
            <TokenButtons onInsert={insertToken} disabled={blocked} />
          </section>

          {error && <Alert>{errorText(error)}</Alert>}
          {sent !== null && <Alert tone="success">{t("campaigns.sent", { count: sent })}</Alert>}
          {confirming && <Alert tone="warning">{t("campaigns.confirm", { count: recipients })}</Alert>}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" loading={loading} disabled={!valid || blocked || recipients === 0}>
              {confirming ? t("campaigns.confirmYes") : t("campaigns.sendTo", { count: recipients })}
            </Button>
            {confirming && (
              <Button variant="ghost" onClick={() => setConfirming(false)} disabled={loading}>
                {t("campaigns.cancel")}
              </Button>
            )}
            <p className="text-sm text-muted">
              {left > 0 ? t("campaigns.left", { count: left }) : t("campaigns.quotaReached", { date: formatDateTime(overview.quota.nextSlotAt, t.locale) })}
            </p>
          </div>
        </form>
      </Card>

      <aside className="flex flex-col gap-3 lg:sticky lg:top-6" aria-label={t("campaigns.previewLabel")}>
        <p className="px-1 text-sm font-semibold text-muted">{t("campaigns.previewTitle")}</p>
        <LockScreenPreview merchant={account.merchant.name} header={fillMessage(header, ctx, units)} body={fillMessage(body, ctx, units)} />
        {!walletConfigured(account) && <p className="rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">{t("campaigns.walletMissing")}</p>}
        <p className="px-1 text-xs text-muted">{t("campaigns.walletNote")}</p>
      </aside>
    </div>
  );
}

function History({ overview }: { overview: CampaignOverview }) {
  const t = useT("dashboard");
  if (overview.campaigns.length === 0) {
    return (
      <Card className="flex items-center gap-3 text-muted">
        <MegaphoneIcon className="size-6 shrink-0" />
        {t("campaigns.empty")}
      </Card>
    );
  }
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{t("campaigns.historyTitle")}</h2>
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
  const t = useT("dashboard");
  const rate = campaign.recipients > 0 ? campaign.returned / campaign.recipients : 0;
  return (
    <li className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {campaign.header}
          <Badge>{t.dynamic(`campaigns.kinds.${campaign.kind}`) ?? campaign.kind}</Badge>
        </p>
        <p className="text-sm text-ink/80">{campaign.body}</p>
        <p className="mt-1 text-xs text-muted">
          {formatDate(campaign.createdAt, t.locale)} · {segmentName(campaign.segment, t)} · {t("campaigns.recipients", { count: campaign.recipients })}
        </p>
      </div>
      <p className="flex shrink-0 items-center gap-1.5 text-sm font-medium">
        <CheckCircleIcon className="size-4 text-success" />
        {t("campaigns.returned", { count: campaign.returned, days: returnDays })}
        {campaign.recipients > 0 && <span className="text-muted">({formatNumber(t.locale, rate, { style: "percent", maximumFractionDigits: 0 })})</span>}
      </p>
    </li>
  );
}
