"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { Alert, Badge, Button, Card, Field, Select, Skeleton } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import { formatDateTime, type HistoryItem, type HistoryPage, type StaffMember, type Store } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useT } from "@/lib/i18n/client";
import { formatNumber } from "@/lib/i18n/format";
import type { Translator } from "@/lib/i18n/translator";
import { useDashboard } from "../dashboard-context";

// Libellés : history.types, history.methods.
const TYPES = ["", "earn", "redeem", "adjust"] as const;

function what(item: HistoryItem, t: Translator<"dashboard">): string {
  if (item.type === "redeem") return t("history.redeem");
  const delta = `${item.delta > 0 ? "+" : ""}${item.delta}`;
  if (item.type === "adjust") return t("history.adjust", { delta });
  if (item.method === "enroll") return t("history.welcome", { delta });
  if (item.method === "referral") return t("history.referral", { delta });
  return item.amount !== null ? t("history.earnAmount", { delta, amount: formatNumber(t.locale, item.amount, { style: "currency", currency: "EUR" }) }) : delta;
}

type Filters = { store: string; staff: string; type: string };

export function HistoryView() {
  const t = useT("dashboard");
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
        <h1 className="text-3xl font-bold">{t("history.title")}</h1>
        <p className="mt-1 text-muted">{t("history.intro")}</p>
      </div>
      <Card className="grid gap-4 sm:grid-cols-3">
        <Field label={t("history.operations")}>
          <Select value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
            {TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`history.types.${type || "all"}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("history.staff")}>
          <Select value={filters.staff} onChange={(e) => setFilters({ ...filters, staff: e.target.value })}>
            <option value="">{t("history.allStaff")}</option>
            {(staff.data ?? []).map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </Select>
        </Field>
        {multiStore && (
          <Field label={t("history.store")}>
            <Select value={filters.store} onChange={(e) => setFilters({ ...filters, store: e.target.value })}>
              <option value="">{t("history.allStores")}</option>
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
  const t = useT("dashboard");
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
    <Card className="text-muted">{t("history.empty")}</Card>
  ) : (
    <Card className="p-0">
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 ${item.voided ? "text-muted" : ""}`}>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                <span className={item.voided ? "line-through" : ""}>{what(item, t)}</span>
                {item.voided && <Badge tone="danger">{t("history.voided")}</Badge>}
                <span className="text-muted">·</span>
                {item.customer.deleted ? (
                  <span className="text-muted">{t("history.deletedCustomer")}</span>
                ) : (
                  <Link href={`/dashboard/clients/${item.customer.id}`} className="text-brand hover:underline">
                    {item.customer.firstName}
                  </Link>
                )}
              </p>
              <p className="text-sm text-muted">
                {t.dynamic(`history.methods.${item.method}`) ?? item.method}
                {item.staffName ? ` · ${item.staffName}` : ""}
                {multiStore && item.storeName ? ` · ${item.storeName}` : ""}
                {item.deviceLabel ? ` · ${item.deviceLabel}` : ""}
                {item.reason ? ` · ${t("customer.reason", { reason: item.reason })}` : ""}
              </p>
            </div>
            <p className="text-sm text-muted tabular-nums">{formatDateTime(item.createdAt, t.locale)}</p>
          </li>
        ))}
      </ul>
      {cursor && (
        <div className="border-t border-line p-3 text-center">
          <Button variant="ghost" onClick={() => void more()} loading={loadingMore}>
            {t("history.more")}
          </Button>
        </div>
      )}
    </Card>
  );
}
