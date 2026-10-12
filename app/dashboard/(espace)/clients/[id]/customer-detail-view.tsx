"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Alert, Button, Card, Field, Input, PageSpinner } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { formatDate, formatDateTime, type CustomerDetail } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useDashboard } from "../../dashboard-context";

const METHOD_LABELS: Record<string, string> = {
  scan: "scan",
  phone: "téléphone",
  scanner_usb: "douchette",
  counter_qr: "QR du comptoir",
  nfc: "NFC",
  enroll: "bienvenue",
  dashboard: "tableau de bord",
};

export function CustomerDetailView({ id }: { id: string }) {
  const { onAuthError, readOnly } = useDashboard();
  const detail = useApiData<CustomerDetail>(`/api/v1/dashboard/customers/${encodeURIComponent(id)}`, onAuthError);

  if (detail.error) {
    return (
      <>
        <BackLink />
        <Alert>{detail.error.code === "CUSTOMER_NOT_FOUND" || detail.error.code === "INVALID_INPUT" ? "Client introuvable ou supprimé." : errorText(detail.error)}</Alert>
      </>
    );
  }
  if (!detail.data) return <PageSpinner />;

  const c = detail.data;
  const activeCard = c.cards.find((card) => card.status === "active");
  return (
    <>
      <BackLink />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{c.firstName}</h1>
          <p className="text-muted">Client depuis le {formatDate(c.createdAt)}</p>
        </div>
        {activeCard && (
          <p className="text-lg">
            <span className="text-3xl font-bold">{activeCard.balance}</span> / {activeCard.goal}
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <dl className="grid gap-3 sm:grid-cols-2">
              <Info label="Téléphone" value={<span className="font-mono">{c.phoneE164}</span>} />
              <Info label="Dernière visite" value={formatDate(c.lastVisitAt)} />
              <Info label="Offres sur la carte" value={c.consentMarketingAt ? `Acceptées le ${formatDate(c.consentMarketingAt)}` : "Refusées"} />
              <Info label="Anniversaire" value={c.birthday ? formatDate(c.birthday) : "—"} />
            </dl>
          </Card>

          <Card>
            <h2 className="mb-2 text-lg font-semibold">Historique</h2>
            {c.history.length === 0 ? (
              <p className="text-sm text-muted">Aucune opération.</p>
            ) : (
              <ul className="divide-y divide-line">
                {c.history.map((op) => (
                  <li key={op.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                    <div className={op.voidedAt ? "text-muted line-through" : ""}>
                      <p className="font-medium">
                        {op.type === "redeem" ? "Récompense utilisée" : op.type === "adjust" ? "Correction" : "Passage"}{" "}
                        <span className={op.delta >= 0 ? "text-success" : "text-danger"}>
                          {op.delta >= 0 ? "+" : "−"}
                          {Math.abs(op.delta)}
                        </span>
                      </p>
                      <p className="text-xs text-muted">
                        {formatDateTime(op.createdAt)} · {METHOD_LABELS[op.method] ?? op.method}
                        {op.staffName ? ` · ${op.staffName}` : ""}
                        {op.reason ? ` · « ${op.reason} »` : ""}
                      </p>
                    </div>
                    {op.voidedAt && <span className="shrink-0 text-xs text-muted">annulée</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {activeCard && <AdjustForm customerId={c.id} disabled={readOnly} onDone={detail.reload} />}
          <EraseCustomer customerId={c.id} firstName={c.firstName} />
        </div>
      </div>
    </>
  );
}

function BackLink() {
  return (
    <Link href="/dashboard/clients" className="text-sm text-brand underline">
      ← Tous les clients
    </Link>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5">{value}</dd>
    </div>
  );
}

// Correction manuelle (SPEC §5.4) : raison obligatoire, tracée dans le journal d'audit.
function AdjustForm({ customerId, disabled, onDone }: { customerId: string; disabled: boolean; onDone: () => void }) {
  const { onAuthError } = useDashboard();
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<ApiClientError | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const key = useRef<string | null>(null); // même clé si on renvoie après une coupure réseau

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setDone(null);
    key.current ??= crypto.randomUUID();
    try {
      await api(`/api/v1/dashboard/customers/${encodeURIComponent(customerId)}/adjustments`, {
        method: "POST",
        body: { delta: Number(delta), reason },
        headers: { "idempotency-key": key.current },
      });
      key.current = null;
      setDone(`Correction de ${Number(delta) > 0 ? "+" : ""}${delta} enregistrée.`);
      setDelta("");
      setReason("");
      onDone();
    } catch (caught) {
      if (!(caught instanceof ApiClientError && caught.code === "NETWORK")) key.current = null;
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }

  const value = Number(delta);
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Corriger le solde</h2>
        <Field label="Tampons ou points à ajouter (négatif pour retirer)" error={error?.fieldMessage("delta")}>
          <Input
            value={delta}
            onChange={(e) => {
              setDelta(e.target.value.replace(/[^\d-]/g, ""));
              key.current = null;
            }}
            inputMode="numeric"
            placeholder="ex. 2 ou -1"
            disabled={disabled}
          />
        </Field>
        <Field label="Raison" error={error?.fieldMessage("reason")}>
          <Input
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              key.current = null;
            }}
            maxLength={200}
            placeholder="Carte papier reprise, oubli au comptoir…"
            disabled={disabled}
          />
        </Field>
        {error && !error.details.fields?.length && <Alert>{errorText(error)}</Alert>}
        {done && <Alert tone="success">{done}</Alert>}
        <Button type="submit" loading={loading} disabled={disabled || !Number.isInteger(value) || value === 0 || reason.trim().length < 5}>
          Enregistrer la correction
        </Button>
      </form>
    </Card>
  );
}

// Suppression = anonymisation (SPEC §9) : l'historique reste, sans personne identifiable.
function EraseCustomer({ customerId, firstName }: { customerId: string; firstName: string }) {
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
      <h2 className="text-lg font-semibold">Données personnelles</h2>
      <p className="text-sm text-muted">
        À la demande du client : son prénom et son numéro sont effacés et sa carte désactivée. Les statistiques restent justes.
      </p>
      {error && <Alert>{error}</Alert>}
      {confirming ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-danger">Supprimer définitivement les données de {firstName} ?</p>
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)} disabled={loading}>
              Annuler
            </Button>
            <Button variant="danger" className="flex-1" onClick={erase} loading={loading}>
              Supprimer
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          Supprimer les données du client
        </Button>
      )}
    </Card>
  );
}
