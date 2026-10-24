"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { ChevronLeftIcon } from "@/components/icons";
import { Alert, Badge, Button, Card, Field, Input, PRESSABLE, Skeleton } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { formatBirthday, formatDate, formatDateTime, formatPhone, type CustomerDetail } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useT } from "@/lib/i18n/client";
import { useDashboard } from "../../dashboard-context";

export function CustomerDetailView({ id }: { id: string }) {
  const t = useT("dashboard");
  const { onAuthError, readOnly } = useDashboard();
  const detail = useApiData<CustomerDetail>(`/api/v1/dashboard/customers/${encodeURIComponent(id)}`, onAuthError);

  if (detail.error) {
    return (
      <>
        <BackLink />
        <Alert>{detail.error.code === "CUSTOMER_NOT_FOUND" || detail.error.code === "INVALID_INPUT" ? t("customer.notFound") : errorText(detail.error)}</Alert>
      </>
    );
  }
  if (!detail.data) {
    return (
      <>
        <BackLink />
        <div className="flex flex-col gap-3" aria-hidden>
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-3 h-40 w-full rounded-2xl" />
        </div>
      </>
    );
  }

  const c = detail.data;
  const activeCard = c.cards.find((card) => card.status === "active");
  return (
    <>
      <BackLink />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">{c.firstName}</h1>
          <p className="mt-1 text-muted">{t("customer.since", { date: formatDate(c.createdAt, t.locale) })}</p>
        </div>
        {activeCard && (
          <p className="text-lg text-muted tabular-nums">
            <span className="text-4xl font-bold text-ink">{activeCard.balance}</span> / {activeCard.goal}
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="p-0">
            <dl className="divide-y divide-line">
              <InfoRow label={t("customer.phone")} value={<span className="tabular-nums">{formatPhone(c.phoneE164)}</span>} />
              {c.email && (
                <InfoRow
                  label={t("customer.email")}
                  value={
                    <span className="break-all">
                      {c.email}
                      {c.emailOptOutAt && <span className="text-muted"> · {t("customer.emailOptedOut")}</span>}
                    </span>
                  }
                />
              )}
              <InfoRow label={t("customer.lastVisit")} value={formatDate(c.lastVisitAt, t.locale)} />
              <InfoRow
                label={t("customer.offers")}
                value={c.consentMarketingAt ? t("customer.offersAccepted", { date: formatDate(c.consentMarketingAt, t.locale) }) : t("customer.offersRefused")}
              />
              <InfoRow label={t("customer.birthday")} value={formatBirthday(c.birthday, t.locale)} />
            </dl>
          </Card>

          <section>
            <h2 className="mb-2 px-1 text-xl font-semibold">{t("customer.history")}</h2>
            <Card className="p-0">
              {c.history.length === 0 ? (
                <p className="p-5 text-sm text-muted">{t("customer.noHistory")}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {c.history.map((op) => (
                    <li key={op.id} className="flex items-start justify-between gap-3 px-5 py-3 text-sm">
                      <div className={op.voidedAt ? "text-muted line-through" : ""}>
                        <p className="font-medium">
                          {t(op.type === "redeem" ? "customer.opRedeem" : op.type === "adjust" ? "customer.opAdjust" : "customer.opEarn")}{" "}
                          <span className={`tabular-nums ${op.delta >= 0 ? "text-success" : "text-danger"}`}>
                            {op.delta >= 0 ? "+" : "−"}
                            {Math.abs(op.delta)}
                          </span>
                        </p>
                        <p className="text-xs text-muted">
                          {formatDateTime(op.createdAt, t.locale)} · {t.dynamic(`customer.methods.${op.method}`) ?? op.method}
                          {op.staffName ? ` · ${op.staffName}` : ""}
                          {op.reason ? ` · ${t("customer.reason", { reason: op.reason })}` : ""}
                        </p>
                      </div>
                      {op.voidedAt && <Badge>{t("customer.voided")}</Badge>}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {activeCard && <AdjustForm customerId={c.id} disabled={readOnly} onDone={detail.reload} />}
          <EraseCustomer customerId={c.id} firstName={c.firstName} />
        </div>
      </div>
    </>
  );
}

// Retour en haut à gauche, à l'endroit habituel.
function BackLink() {
  const t = useT("dashboard");
  return (
    <Link href="/dashboard/clients" className={`-ml-2 inline-flex h-9 items-center gap-0.5 self-start rounded-full pr-3 pl-1 font-medium text-brand hover:bg-brand-soft ${PRESSABLE}`}>
      <ChevronLeftIcon className="size-5" />
      {t("customer.back")}
    </Link>
  );
}

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 py-3.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

// Correction manuelle (SPEC §5.4) : raison obligatoire, tracée dans le journal d'audit.
function AdjustForm({ customerId, disabled, onDone }: { customerId: string; disabled: boolean; onDone: () => void }) {
  const t = useT("dashboard");
  const { onAuthError } = useDashboard();
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState({ delta: false, reason: false });
  const [error, setError] = useState<ApiClientError | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const key = useRef<string | null>(null); // même clé si on renvoie après une coupure réseau

  const value = Number(delta);
  const deltaIssue = !Number.isInteger(value) || value === 0 || Math.abs(value) > 1000 ? t("customer.deltaIssue") : null;
  const reasonIssue = reason.trim().length < 5 ? t("customer.reasonIssue") : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched({ delta: true, reason: true });
    if (deltaIssue || reasonIssue) return;
    setLoading(true);
    setError(null);
    setDone(null);
    key.current ??= crypto.randomUUID();
    try {
      await api(`/api/v1/dashboard/customers/${encodeURIComponent(customerId)}/adjustments`, {
        method: "POST",
        body: { delta: value, reason },
        headers: { "idempotency-key": key.current },
      });
      key.current = null;
      setDone(t("customer.adjustDone", { delta: `${value > 0 ? "+" : ""}${value}` }));
      setDelta("");
      setReason("");
      setTouched({ delta: false, reason: false });
      onDone();
    } catch (caught) {
      if (!(caught instanceof ApiClientError && caught.code === "NETWORK")) key.current = null;
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <h2 className="text-xl font-semibold">{t("customer.adjustTitle")}</h2>
        <Field label={t("customer.delta")} hint={t("customer.deltaHint")} error={error?.fieldMessage("delta") ?? (touched.delta && delta ? deltaIssue : null)}>
          <Input
            value={delta}
            onChange={(e) => {
              setDelta(e.target.value.replace(/[^\d-]/g, ""));
              key.current = null;
            }}
            onBlur={() => setTouched((prev) => ({ ...prev, delta: true }))}
            invalid={touched.delta && Boolean(delta) && Boolean(deltaIssue)}
            inputMode="numeric"
            placeholder="2"
            className="tabular-nums"
            disabled={disabled}
          />
        </Field>
        <Field label={t("customer.reasonLabel")} error={error?.fieldMessage("reason") ?? (touched.reason && reason ? reasonIssue : null)}>
          <Input
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              key.current = null;
            }}
            onBlur={() => setTouched((prev) => ({ ...prev, reason: true }))}
            invalid={touched.reason && Boolean(reason) && Boolean(reasonIssue)}
            maxLength={200}
            placeholder={t("customer.reasonPlaceholder")}
            disabled={disabled}
          />
        </Field>
        {error && !error.details.fields?.length && <Alert>{errorText(error)}</Alert>}
        {done && <Alert tone="success">{done}</Alert>}
        <Button type="submit" loading={loading} disabled={disabled || Boolean(deltaIssue || reasonIssue)}>
          {t("customer.adjustSubmit")}
        </Button>
      </form>
    </Card>
  );
}

// Suppression = anonymisation (SPEC §9) : l'historique reste, sans personne identifiable.
function EraseCustomer({ customerId, firstName }: { customerId: string; firstName: string }) {
  const t = useT("dashboard");
  const { onAuthError } = useDashboard();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function erase() {
    setLoading(true);
    setError(null);
    try {
      await api(`/api/v1/dashboard/customers/${encodeURIComponent(customerId)}`, { method: "DELETE" });
      router.replace("/dashboard/clients");
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(errorText(caught));
      setLoading(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{t("customer.eraseTitle")}</h2>
      <p className="text-sm text-muted">{t("customer.eraseBody")}</p>
      {error && <Alert>{error}</Alert>}
      {confirming ? (
        <div className="flex animate-fade-up flex-col gap-2">
          <p className="text-sm font-semibold text-danger">{t("customer.eraseConfirm", { name: firstName })}</p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)} disabled={loading}>
              {t("actions.cancel")}
            </Button>
            <Button variant="danger" className="flex-1" onClick={erase} loading={loading}>
              {t("actions.delete")}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setConfirming(true)} className="text-danger">
          {t("customer.erase")}
        </Button>
      )}
    </Card>
  );
}
