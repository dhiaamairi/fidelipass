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
  SEGMENT_OPTIONS,
  type AtRiskCustomer,
  type CustomerListItem,
  type CustomerPage,
  type Segment,
} from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useDashboard } from "../dashboard-context";
import { Chips } from "../programme/editor-parts";
import { ProBadge } from "../pro-notice";
import { useNow } from "../use-now";

const PAGE_SIZE = 25;
const TABS = [
  { value: "all", label: "Tous les clients" },
  { value: "at-risk", label: "À relancer" },
] as const;

export function CustomersView({ initialTab }: { initialTab: "all" | "at-risk" }) {
  const [tab, setTab] = useState<"all" | "at-risk">(initialTab);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold">Clients</h1>
        {/* Export réservé au patron, tracé dans le journal d'audit (numéros complets). */}
        <a
          href="/api/v1/dashboard/customers/export"
          download
          className={`inline-flex h-9 items-center rounded-full px-3 text-sm font-medium text-brand hover:bg-brand-soft ${PRESSABLE}`}
        >
          Exporter (CSV)
        </a>
      </div>
      <SegmentedControl label="Vue" options={TABS} value={tab} onChange={setTab} className="w-full sm:w-80" />
      {tab === "all" ? <AllCustomers /> : <AtRiskCustomers />}
    </>
  );
}

function AllCustomers() {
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
          placeholder="Prénom ou numéro de téléphone"
          aria-label="Rechercher un client"
          enterKeyHint="search"
          className="h-11 w-full rounded-xl bg-fill pr-11 pl-11 text-base text-ink outline-none placeholder:text-muted focus:ring-4 focus:ring-brand/15"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Effacer la recherche"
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
              label="Groupe de clients"
              options={SEGMENT_OPTIONS.map((option) => ({ id: option.id, label: counts ? `${option.label} · ${counts[option.id]}` : option.label }))}
              value={segment}
              onChange={(next) => {
                setSegment(next);
                setItems(null);
              }}
              wrap
            />
            <p className="text-sm text-muted">{SEGMENT_OPTIONS.find((option) => option.id === segment)?.hint}</p>
          </div>
        ) : (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <ProBadge />
            Groupes de clients (fidèles, à risque, proches d&apos;une récompense…) avec l&apos;
            <Link href="/dashboard/abonnement" className="font-semibold text-brand hover:underline">
              offre Pro
            </Link>
          </p>
        ))}

      {error && <Alert>{error}</Alert>}
      {!items ? (
        !error && <TableSkeleton />
      ) : items.length === 0 ? (
        <Card>
          <p className="text-muted">
            {search
              ? "Aucun client ne correspond à cette recherche."
              : segment !== "all"
                ? "Aucun client dans ce groupe pour l'instant."
                : "Pas encore de client. Affichez votre QR code au comptoir pour les premières inscriptions."}
          </p>
        </Card>
      ) : (
        <CustomerList
          rows={items.map((c) => ({
            id: c.id,
            firstName: c.firstName,
            detail: `${lastVisitLabel(c.lastVisitAt, now)} · ${c.phone}`,
            columns: [c.phone, String(c.balance ?? "—"), lastVisitLabel(c.lastVisitAt, now)],
            balance: c.balance === null ? "—" : String(c.balance),
            consent: c.consentMarketing,
          }))}
          headers={["Téléphone", "Solde", "Dernière visite"]}
        />
      )}
      {cursor && (
        <Button variant="secondary" onClick={loadMore} loading={loadingMore} className="self-center">
          Afficher plus
        </Button>
      )}
    </>
  );
}

const DAY_OPTIONS = [
  { value: 30, label: "30 jours" },
  { value: 60, label: "60 jours" },
  { value: 90, label: "90 jours" },
] as const;

function AtRiskCustomers() {
  const { onAuthError } = useDashboard();
  const now = useNow();
  const [days, setDays] = useState<(typeof DAY_OPTIONS)[number]["value"]>(30);
  const list = useApiData<AtRiskCustomer[]>(`/api/v1/dashboard/customers/at-risk?days=${days}`, onAuthError);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted">Pas revenus depuis plus de</span>
        <SegmentedControl label="Absence" options={DAY_OPTIONS} value={days} onChange={setDays} className="w-full sm:w-72" />
      </div>
      {list.error ? (
        <Alert>{errorText(list.error)}</Alert>
      ) : !list.data ? (
        <TableSkeleton />
      ) : list.data.length === 0 ? (
        <Card>
          <p className="text-muted">Aucun client absent depuis {days} jours.</p>
        </Card>
      ) : (
        <CustomerList
          rows={list.data.map((c) => ({
            id: c.id,
            firstName: c.firstName,
            detail: lastVisitLabel(c.lastVisitAt, now),
            columns: [lastVisitLabel(c.lastVisitAt, now), `${c.balance} / ${c.goal}`],
            balance: `${c.balance}/${c.goal}`,
            consent: c.consentMarketing,
          }))}
          headers={["Dernière visite", "Solde"]}
        />
      )}
      <p className="text-xs text-muted">
        Relance automatique : chaque jour à 10 h, un message arrive sur la carte des clients absents qui ont accepté les offres (une fois par absence). Délai
        et texte dans{" "}
        <Link href="/dashboard/automatisations" className="font-semibold text-brand hover:underline">
          Automatisations
        </Link>
        .
      </p>
    </>
  );
}

type Row = { id: string; firstName: string; detail: string; columns: string[]; balance: string; consent: boolean };

// Téléphone : liste à toucher (une ligne = un client). Ordinateur : tableau.
function CustomerList({ rows, headers }: { rows: Row[]; headers: string[] }) {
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
            <th className="px-5 py-3 font-semibold">Client</th>
            {headers.map((header) => (
              <th key={header} className="px-5 py-3 font-semibold">
                {header}
              </th>
            ))}
            <th className="px-5 py-3 font-semibold">Offres</th>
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
              <td className="px-5 py-3.5">{row.consent ? <Badge tone="success">Oui</Badge> : <Badge>Non</Badge>}</td>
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
