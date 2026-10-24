"use client";

import { useState, type FormEvent } from "react";
import { Alert, Badge, Button, Card, Field, Input, Skeleton, Switch } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { formatDateTime, hasFeature, type DashboardOffer } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useT } from "@/lib/i18n/client";
import { useDashboard } from "../dashboard-context";
import { ProNotice } from "../pro-notice";

// Offres limitées (offre Pro) : création, liste avec leur état et leurs utilisations, arrêt.
export function OffersView() {
  const t = useT("dashboard");
  const { account, readOnly, onAuthError } = useDashboard();
  const offers = useApiData<{ offers: DashboardOffer[]; allowed: boolean }>("/api/v1/dashboard/offers", onAuthError);
  const pro = hasFeature(account, "offers");

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">{t("offers.title")}</h1>
        <p className="mt-1 max-w-2xl text-muted">{t("offers.intro")}</p>
      </div>
      {!pro && <ProNotice title={t("offers.proTitle")}>{t("offers.proText")}</ProNotice>}
      {pro && !readOnly && <NewOffer onCreated={offers.reload} />}
      {offers.error ? (
        <Alert>{errorText(offers.error)}</Alert>
      ) : !offers.data ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : offers.data.offers.length === 0 ? (
        <p className="text-muted">{t("offers.empty")}</p>
      ) : (
        <Card className="flex flex-col divide-y divide-line p-0">
          {offers.data.offers.map((offer) => (
            <OfferRow key={offer.id} offer={offer} onChanged={offers.reload} />
          ))}
        </Card>
      )}
    </>
  );
}

// Valeur d'un champ datetime-local (« 2026-10-24T18:30 »), à l'heure de l'appareil du patron.
function localInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function NewOffer({ onCreated }: { onCreated: () => void }) {
  const t = useT("dashboard");
  const { onAuthError } = useDashboard();
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [startsAt, setStartsAt] = useState(() => localInput(new Date()));
  const [endsAt, setEndsAt] = useState(() => localInput(new Date(Date.now() + 7 * 86_400_000)));
  const [once, setOnce] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [created, setCreated] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setCreated(false);
    try {
      await api("/api/v1/dashboard/offers", {
        method: "POST",
        body: {
          title: title.trim(),
          details: details.trim() || null,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          oncePerCustomer: once,
        },
      });
      setTitle("");
      setDetails("");
      setCreated(true);
      onCreated();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="flex max-w-2xl flex-col gap-4">
      <h2 className="text-xl font-semibold">{t("offers.new")}</h2>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label={t("offers.titleLabel")} error={error?.fieldMessage("title")}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder={t("offers.titlePlaceholder")} />
        </Field>
        <Field label={t("offers.details")} error={error?.fieldMessage("details")}>
          <Input value={details} onChange={(e) => setDetails(e.target.value)} maxLength={200} placeholder={t("offers.detailsPlaceholder")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("offers.starts")} error={error?.fieldMessage("startsAt")}>
            <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </Field>
          <Field label={t("offers.ends")} error={error?.fieldMessage("endsAt")}>
            <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </Field>
        </div>
        <Switch label={t("offers.once")} checked={once} onChange={setOnce} />
        {error && !error.details.fields?.length && <Alert>{errorText(error)}</Alert>}
        {created && <Alert tone="success">{t("offers.created")}</Alert>}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={loading} disabled={title.trim().length < 2 || !startsAt || !endsAt}>
            {t("offers.create")}
          </Button>
          <p className="text-sm text-muted">{t("offers.tip")}</p>
        </div>
      </form>
    </Card>
  );
}

function OfferRow({ offer, onChanged }: { offer: DashboardOffer; onChanged: () => void }) {
  const t = useT("dashboard");
  const { onAuthError } = useDashboard();
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const ended = offer.stoppedAt !== null || new Date(offer.endsAt).getTime() <= now;
  const upcoming = !ended && new Date(offer.startsAt).getTime() > now;

  // Arrêter une offre reste possible même en lecture seule (comme couper une option).
  async function stop() {
    setStopping(true);
    setError(null);
    try {
      await api("/api/v1/dashboard/offers", { method: "PATCH", body: { id: offer.id, stopped: true } });
      onChanged();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(errorText(caught));
      setStopping(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {offer.title}
          <Badge tone={ended ? "neutral" : "success"}>{ended ? t("offers.ended") : upcoming ? t("offers.upcoming") : t("offers.running")}</Badge>
          {offer.oncePerCustomer && <Badge>{t("offers.onceBadge")}</Badge>}
        </p>
        {offer.details && <p className="text-sm text-muted">{offer.details}</p>}
        <p className="text-sm text-muted">
          {t("offers.from", { start: formatDateTime(offer.startsAt, t.locale), end: formatDateTime(offer.stoppedAt ?? offer.endsAt, t.locale) })} ·{" "}
          {t("offers.uses", { count: offer.uses })}
        </p>
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
      {!ended && (
        <Button variant="secondary" onClick={() => void stop()} loading={stopping}>
          {t("offers.stop")}
        </Button>
      )}
    </div>
  );
}
