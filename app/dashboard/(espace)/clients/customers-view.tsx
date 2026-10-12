"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import { Alert, Button, Card, Input, PageSpinner } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import { lastVisitLabel, type AtRiskCustomer, type CustomerListItem, type CustomerPage } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useDashboard } from "../dashboard-context";
import { useNow } from "../use-now";

const PAGE_SIZE = 25;

export function CustomersView({ initialTab }: { initialTab: "all" | "at-risk" }) {
  const [tab, setTab] = useState(initialTab);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Clients</h1>
        {/* Export réservé au patron, tracé dans le journal d'audit (numéros complets). */}
        <a href="/api/v1/dashboard/customers/export" download className="text-sm font-medium text-brand underline">
          Exporter (CSV)
        </a>
      </div>
      <div className="flex gap-1 border-b border-line">
        {(
          [
            ["all", "Tous les clients"],
            ["at-risk", "À relancer"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === id ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "all" ? <AllCustomers /> : <AtRiskCustomers />}
    </>
  );
}

function AllCustomers() {
  const { onAuthError } = useDashboard();
  const now = useNow();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<string | null>(null);
  const [items, setItems] = useState<CustomerListItem[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // Recherche en POST : ni prénom ni numéro dans l'URL (journaux de requêtes).
  function fetchPage(term: string | null, after: string | null): Promise<CustomerPage> {
    if (term) return api<CustomerPage>("/api/v1/dashboard/customers/search", { method: "POST", body: { search: term, cursor: after ?? undefined, limit: PAGE_SIZE } });
    return api<CustomerPage>(`/api/v1/dashboard/customers?limit=${PAGE_SIZE}${after ? `&cursor=${encodeURIComponent(after)}` : ""}`);
  }

  function handleError(caught: unknown) {
    if (!onAuthError(caught)) setError(errorText(caught));
  }
  const onError = useEffectEvent((caught: unknown) => handleError(caught));
  const load = useEffectEvent((term: string | null, isActive: () => boolean) => {
    fetchPage(term, null).then(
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
    load(search, () => active);
    return () => {
      active = false;
    };
  }, [search]);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage(search, cursor);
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
    setItems(null);
    setSearch(query.trim() || null);
  }

  return (
    <>
      <form onSubmit={submit} className="flex gap-2" role="search">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Prénom ou numéro de téléphone" className="flex-1" aria-label="Rechercher un client" />
        <Button type="submit" variant="secondary">
          Rechercher
        </Button>
        {search && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setQuery("");
              setItems(null);
              setSearch(null);
            }}
          >
            Effacer
          </Button>
        )}
      </form>
      {error && <Alert>{error}</Alert>}
      {!items ? (
        !error && <PageSpinner />
      ) : items.length === 0 ? (
        <Card>
          <p className="text-muted">
            {search ? "Aucun client ne correspond à cette recherche." : "Pas encore de client. Affichez votre QR code au comptoir pour les premières inscriptions."}
          </p>
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Client</th>
                <th className="px-4 py-3 font-semibold">Téléphone</th>
                <th className="px-4 py-3 font-semibold">Solde</th>
                <th className="px-4 py-3 font-semibold">Dernière visite</th>
                <th className="px-4 py-3 font-semibold">Offres</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.map((c) => (
                <tr key={c.id} className="hover:bg-canvas">
                  <td className="px-4 py-3 font-medium">
                    <Link href={`/dashboard/clients/${c.id}`} className="hover:text-brand hover:underline">
                      {c.firstName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-mono text-muted">{c.phone}</td>
                  <td className="px-4 py-3">{c.balance ?? "—"}</td>
                  <td className="px-4 py-3 text-muted">{lastVisitLabel(c.lastVisitAt, now)}</td>
                  <td className="px-4 py-3">{c.consentMarketing ? "Oui" : <span className="text-muted">Non</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {cursor && (
        <Button variant="secondary" onClick={loadMore} loading={loadingMore} className="self-center">
          Afficher plus
        </Button>
      )}
    </>
  );
}

function AtRiskCustomers() {
  const { onAuthError } = useDashboard();
  const now = useNow();
  const [days, setDays] = useState(30);
  const list = useApiData<AtRiskCustomer[]>(`/api/v1/dashboard/customers/at-risk?days=${days}`, onAuthError);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Pas revenus depuis plus de</span>
        {[30, 60, 90].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDays(d)}
            aria-pressed={days === d}
            className={`rounded-lg px-3 py-1.5 font-medium ${days === d ? "bg-brand text-white" : "border border-line bg-surface hover:bg-canvas"}`}
          >
            {d} jours
          </button>
        ))}
      </div>
      {list.error ? (
        <Alert>{errorText(list.error)}</Alert>
      ) : !list.data ? (
        <PageSpinner />
      ) : list.data.length === 0 ? (
        <Card>
          <p className="text-muted">Aucun client absent depuis {days} jours.</p>
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">Client</th>
                <th className="px-4 py-3 font-semibold">Dernière visite</th>
                <th className="px-4 py-3 font-semibold">Solde</th>
                <th className="px-4 py-3 font-semibold">Accepte les offres</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.data.map((c) => (
                <tr key={c.id} className="hover:bg-canvas">
                  <td className="px-4 py-3 font-medium">
                    <Link href={`/dashboard/clients/${c.id}`} className="hover:text-brand hover:underline">
                      {c.firstName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted">{lastVisitLabel(c.lastVisitAt, now)}</td>
                  <td className="px-4 py-3">
                    {c.balance} / {c.goal}
                  </td>
                  <td className="px-4 py-3">{c.consentMarketing ? "Oui" : <span className="text-muted">Non</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-muted">
        Relance automatique : chaque jour à 10 h, un message arrive sur la carte des clients absents depuis 30 jours qui ont accepté les offres (une fois par absence).
      </p>
    </>
  );
}
