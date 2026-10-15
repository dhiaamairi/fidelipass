"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { Alert, Badge, Button, Card, Field, Select, Skeleton } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import { formatDateTime, type HistoryItem, type HistoryPage, type StaffMember, type Store } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useDashboard } from "../dashboard-context";

const TYPES = [
  { value: "", label: "Toutes les opérations" },
  { value: "earn", label: "Tampons et points" },
  { value: "redeem", label: "Récompenses" },
  { value: "adjust", label: "Corrections" },
] as const;

const METHODS: Record<string, string> = {
  scan: "Scan de la carte",
  phone: "Recherche par téléphone",
  counter_qr: "QR du comptoir",
  nfc: "Présentoir NFC",
  scanner_usb: "Douchette",
  dashboard: "Tableau de bord",
  enroll: "Inscription",
};

function what(item: HistoryItem): string {
  if (item.type === "redeem") return "Récompense utilisée";
  if (item.type === "adjust") return `Correction ${item.delta > 0 ? "+" : ""}${item.delta}`;
  return item.method === "enroll"
    ? `Bienvenue +${item.delta}`
    : `+${item.delta}${item.amount !== null ? ` (${item.amount.toLocaleString("fr-FR", { style: "currency", currency: "EUR" })})` : ""}`;
}

type Filters = { store: string; staff: string; type: string };

export function HistoryView() {
  const { onAuthError } = useDashboard();
  const stores = useApiData<Store[]>("/api/v1/dashboard/stores", onAuthError);
  const staff = useApiData<StaffMember[]>("/api/v1/dashboard/staff", onAuthError);
  const [filters, setFilters] = useState<Filters>({
    store: "",
    staff: "",
    type: "",
  });
  const multiStore = (stores.data?.length ?? 0) > 1;
  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">Historique</h1>
        <p className="mt-1 text-muted">Toutes les opérations du comptoir et du tableau de bord, annulations comprises. Rien n&apos;est jamais effacé.</p>
      </div>
      <Card className="grid gap-4 sm:grid-cols-3">
        <Field label="Opérations">
          <Select value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Employé">
          <Select value={filters.staff} onChange={(e) => setFilters({ ...filters, staff: e.target.value })}>
            <option value="">Toute l&apos;équipe</option>
            {(staff.data ?? []).map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </Select>
        </Field>
        {multiStore && (
          <Field label="Boutique">
            <Select value={filters.store} onChange={(e) => setFilters({ ...filters, store: e.target.value })}>
              <option value="">Toutes les boutiques</option>
              {(stores.data ?? []).map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </Card>
      {/* Nouveaux filtres : nouvelle liste (repart de la première page). */}
      <HistoryList key={`${filters.type}|${filters.staff}|${filters.store}`} filters={filters} multiStore={multiStore} />
    </>
  );
}

function HistoryList({ filters, multiStore }: { filters: Filters; multiStore: boolean }) {
  const { onAuthError } = useDashboard();
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const path = (after: string | null) => {
    const params = new URLSearchParams({ limit: "30" });
    if (filters.store) params.set("store", filters.store);
    if (filters.staff) params.set("staff", filters.staff);
    if (filters.type) params.set("type", filters.type);
    if (after) params.set("cursor", after);
    return `/api/v1/dashboard/transactions?${params}`;
  };
  function handleError(caught: unknown) {
    if (!onAuthError(caught)) setError(errorText(caught));
  }
  const onError = useEffectEvent((caught: unknown) => handleError(caught));
  const load = useEffectEvent((isActive: () => boolean) => {
    api<HistoryPage>(path(null)).then(
      (page) => {
        if (!isActive()) return;
        setItems(page.items);
        setCursor(page.nextCursor);
        setError(null);
      },
      (caught: unknown) => isActive() && onError(caught),
    );
  });
  useEffect(() => {
    let active = true;
    load(() => active);
    return () => {
      active = false;
    };
  }, []);

  async function more() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await api<HistoryPage>(path(cursor));
      setItems((current) => [...(current ?? []), ...page.items]);
      setCursor(page.nextCursor);
    } catch (caught) {
      handleError(caught);
    } finally {
      setLoadingMore(false);
    }
  }

  return error ? (
    <Alert>{error}</Alert>
  ) : items === null ? (
    <Skeleton className="h-80 w-full rounded-2xl" />
  ) : items.length === 0 ? (
    <Card className="text-muted">Aucune opération pour ces filtres.</Card>
  ) : (
    <Card className="p-0">
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 ${item.voided ? "text-muted" : ""}`}>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                <span className={item.voided ? "line-through" : ""}>{what(item)}</span>
                {item.voided && <Badge tone="danger">Annulée</Badge>}
                <span className="text-muted">·</span>
                {item.customer.deleted ? (
                  <span className="text-muted">Client supprimé</span>
                ) : (
                  <Link href={`/dashboard/clients/${item.customer.id}`} className="text-brand hover:underline">
                    {item.customer.firstName}
                  </Link>
                )}
              </p>
              <p className="text-sm text-muted">
                {METHODS[item.method] ?? item.method}
                {item.staffName ? ` · ${item.staffName}` : ""}
                {multiStore && item.storeName ? ` · ${item.storeName}` : ""}
                {item.deviceLabel ? ` · ${item.deviceLabel}` : ""}
                {item.reason ? ` · « ${item.reason} »` : ""}
              </p>
            </div>
            <p className="text-sm text-muted tabular-nums">{formatDateTime(item.createdAt)}</p>
          </li>
        ))}
      </ul>
      {cursor && (
        <div className="border-t border-line p-3 text-center">
          <Button variant="ghost" onClick={() => void more()} loading={loadingMore}>
            Voir plus
          </Button>
        </div>
      )}
    </Card>
  );
}
