"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import { ChevronRightIcon, SearchIcon, XMarkIcon } from "@/components/icons";
import { SegmentedControl } from "@/components/segmented-control";
import { Alert, Badge, Button, Card, PRESSABLE, Skeleton } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import {
  hasFeature,
  lastVisitLabel,
  segmentHint,
  segmentLabel,
  SEGMENTS,
  type AtRiskCustomer,
  type CustomerListItem,
  type CustomerPage,
  type Segment,
} from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useT } from "@/lib/i18n/client";
import { useDashboard } from "../dashboard-context";
import { Chips } from "../programme/editor-parts";
import { ProBadge } from "../pro-notice";
import { useNow } from "../use-now";

const PAGE_SIZE = 25;
const TABS = ["all", "at-risk"] as const;

export function CustomersView({ initialTab }: { initialTab: "all" | "at-risk" }) {
  const t = useT("dashboard");
  const [tab, setTab] = useState<"all" | "at-risk">(initialTab);
  const tabs = TABS.map((value) => ({ value, label: t(`customers.tabs.${value}`) }));
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold">{t("customers.title")}</h1>
        {/* Export réservé au patron, tracé dans le journal d'audit (numéros complets). */}
        <a
          href="/api/v1/dashboard/customers/export"
          download
          className={`inline-flex h-9 items-center rounded-full px-3 text-sm font-medium text-brand hover:bg-brand-soft ${PRESSABLE}`}
        >
          {t("customers.export")}
        </a>
      </div>
      <SegmentedControl label={t("customers.view")} options={tabs} value={tab} onChange={setTab} className="w-full sm:w-80" />
      {tab === "all" ? <AllCustomers /> : <AtRiskCustomers />}
    </>
  );
}

function AllCustomers() {
  const t = useT("dashboard");
  const common = useT("common");
  const { account, onAuthError } = useDashboard();
  const now = useNow();
  const segmentsAllowed = hasFeature(account, "segments");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<string | null>(null);
  const [segment, setSegment] = useState<Segment>("all");
  const [counts, setCounts] = useState<Record<Segment, number> | null>(null);
  const [items, setItems] = useState<CustomerListItem[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Recherche pendant la frappe : le texte s'affiche aussitôt, la requête part après une courte
  // pause (pas une requête par lettre). Entrée lance la recherche tout de suite.
  useEffect(() => {
    const term = query.trim();
    const timer = setTimeout(() => setSearch(term.length >= 2 ? term : null), term ? 250 : 0);
    return () => clearTimeout(timer);
  }, [query]);

  // Recherche en POST : ni prénom ni numéro dans l'URL (journaux de requêtes). La recherche porte
  // sur tous les clients ; le groupe ne filtre que la liste.
  function fetchPage(term: string | null, group: Segment, after: string | null): Promise<CustomerPage> {
    if (term) return api<CustomerPage>("/api/v1/dashboard/customers/search", { method: "POST", body: { search: term, cursor: after ?? undefined, limit: PAGE_SIZE } });
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), segment: group });
    if (after) params.set("cursor", after);
    return api<CustomerPage>(`/api/v1/dashboard/customers?${params}`);
  }

  function handleError(caught: unknown) {
    if (!onAuthError(caught)) setError(errorText(caught));
  }
  const onError = useEffectEvent((caught: unknown) => handleError(caught));
  const load = useEffectEvent((term: string | null, group: Segment, isActive: () => boolean) => {
    fetchPage(term, group, null).then(
      (page) => {
        if (!isActive()) return;
        setItems(page.items);
        setCursor(page.nextCursor);
        if (page.counts) setCounts(page.counts);
        setError(null);
      },
      (caught: unknown) => isActive() && onError(caught),
    );
  });
  useEffect(() => {
    let active = true;
    load(search, segment, () => active);
    return () => {
      active = false;
    };
  }, [search, segment]);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage(search, segment, cursor);
      setItems((prev) => [...(prev ?? []), ...page.items]);
      setCursor(page.nextCursor);
    } catch (caught) {
      handleError(caught);
    } finally {
      setLoadingMore(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setSearch(query.trim() || null);
  }

  return (
    <>
      <form onSubmit={submit} role="search" className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("customers.searchPlaceholder")}
          aria-label={t("customers.searchLabel")}
          enterKeyHint="search"
          className="h-11 w-full rounded-xl bg-fill pr-11 pl-11 text-base text-ink outline-none placeholder:text-muted focus:ring-4 focus:ring-brand/15"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label={t("customers.clearSearch")}
            className="absolute top-1/2 right-2.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-full bg-muted/40 text-surface"
          >
            <XMarkIcon className="size-3.5" strokeWidth={3} />
          </button>
        )}
      </form>

      {!search &&
        (segmentsAllowed ? (
          <div className="flex flex-col gap-2">
            <Chips
              label={t("customers.segmentLabel")}
              options={SEGMENTS.map((id) => ({ id, label: counts ? `${segmentLabel(id, t)} · ${counts[id]}` : segmentLabel(id, t) }))}
              value={segment}
              onChange={(next) => {
                setSegment(next);
                setItems(null);
              }}
              wrap
            />
            <p className="text-sm text-muted">{segmentHint(segment, t)}</p>
          </div>
        ) : (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <ProBadge />
            {t.rich("customers.segmentsPro", {
              link: (text) => (
                <Link href="/dashboard/abonnement" className="font-semibold text-brand hover:underline">
                  {text}
                </Link>
              ),
            })}
          </p>
        ))}

      {error && <Alert>{error}</Alert>}
      {!items ? (
        !error && <TableSkeleton />
      ) : items.length === 0 ? (
        <Card>
          <p className="text-muted">
            {search ? t("customers.noMatch") : segment !== "all" ? t("customers.emptySegment") : t("customers.empty")}
          </p>
        </Card>
      ) : (
        <CustomerList
          rows={items.map((c) => ({
            id: c.id,
            firstName: c.firstName,
            detail: `${lastVisitLabel(c.lastVisitAt, now, common)} · ${c.phone}`,
            columns: [c.phone, String(c.balance ?? "—"), lastVisitLabel(c.lastVisitAt, now, common)],
            balance: c.balance === null ? "—" : String(c.balance),
            consent: c.consentMarketing,
          }))}
          headers={[t("customers.phone"), t("customers.balance"), t("customers.lastVisit")]}
        />
      )}
      {cursor && (
        <Button variant="secondary" onClick={loadMore} loading={loadingMore} className="self-center">
          {t("customers.more")}
        </Button>
      )}
    </>
  );
}

const DAY_OPTIONS = [30, 60, 90] as const;

function AtRiskCustomers() {
  const t = useT("dashboard");
  const common = useT("common");
  const { onAuthError } = useDashboard();
  const now = useNow();
  const [days, setDays] = useState<(typeof DAY_OPTIONS)[number]>(30);
  const dayOptions = DAY_OPTIONS.map((value) => ({ value, label: t(`customers.days.${value}`) }));
  const list = useApiData<AtRiskCustomer[]>(`/api/v1/dashboard/customers/at-risk?days=${days}`, onAuthError);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted">{t("customers.awayFor")}</span>
        <SegmentedControl label={t("customers.absence")} options={dayOptions} value={days} onChange={setDays} className="w-full sm:w-72" />
      </div>
      {list.error ? (
        <Alert>{errorText(list.error)}</Alert>
      ) : !list.data ? (
        <TableSkeleton />
      ) : list.data.length === 0 ? (
        <Card>
          <p className="text-muted">{t("customers.noneAway", { days })}</p>
        </Card>
      ) : (
        <CustomerList
          rows={list.data.map((c) => ({
            id: c.id,
            firstName: c.firstName,
            detail: lastVisitLabel(c.lastVisitAt, now, common),
            columns: [lastVisitLabel(c.lastVisitAt, now, common), `${c.balance} / ${c.goal}`],
            balance: `${c.balance}/${c.goal}`,
            consent: c.consentMarketing,
          }))}
          headers={[t("customers.lastVisit"), t("customers.balance")]}
        />
      )}
      <p className="text-xs text-muted">
        {t.rich("customers.winbackInfo", {
          link: (text) => (
            <Link href="/dashboard/automatisations" className="font-semibold text-brand hover:underline">
              {text}
            </Link>
          ),
        })}
      </p>
    </>
  );
}

type Row = { id: string; firstName: string; detail: string; columns: string[]; balance: string; consent: boolean };

// Téléphone : liste à toucher (une ligne = un client). Ordinateur : tableau.
function CustomerList({ rows, headers }: { rows: Row[]; headers: string[] }) {
  const t = useT("dashboard");
  const router = useRouter();
  return (
    <Card className="overflow-hidden p-0">
      <ul className="divide-y divide-line md:hidden">
        {rows.map((row) => (
          <li key={row.id}>
            <Link href={`/dashboard/clients/${row.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-fill">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{row.firstName}</p>
                <p className="truncate text-sm text-muted">{row.detail}</p>
              </div>
              <span className="font-semibold tabular-nums">{row.balance}</span>
              <ChevronRightIcon className="size-4 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
      <table className="hidden w-full text-left text-sm md:table">
        <thead className="text-xs tracking-wide text-muted uppercase">
          <tr className="border-b border-line">
            <th className="px-5 py-3 font-semibold">{t("customers.customer")}</th>
            {headers.map((header) => (
              <th key={header} className="px-5 py-3 font-semibold">
                {header}
              </th>
            ))}
            <th className="px-5 py-3 font-semibold">{t("customers.offers")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={row.id} onClick={() => router.push(`/dashboard/clients/${row.id}`)} className="cursor-pointer hover:bg-fill">
              <td className="px-5 py-3.5 font-medium">
                <Link href={`/dashboard/clients/${row.id}`} onClick={(e) => e.stopPropagation()} className="hover:text-brand">
                  {row.firstName}
                </Link>
              </td>
              {row.columns.map((value, i) => (
                <td key={i} className="px-5 py-3.5 text-muted tabular-nums">
                  {value}
                </td>
              ))}
              <td className="px-5 py-3.5">{row.consent ? <Badge tone="success">{t("customers.yes")}</Badge> : <Badge>{t("customers.no")}</Badge>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function TableSkeleton() {
  return (
    <Card className="flex flex-col gap-4" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-5 flex-1" />
          <Skeleton className="h-5 w-16" />
        </div>
      ))}
    </Card>
  );
}
