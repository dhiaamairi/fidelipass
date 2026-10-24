"use client";

import { useState, type FormEvent } from "react";
import { NfcIcon, TabletIcon } from "@/components/icons";
import { Alert, Button, Card, Field, Input, Select, Skeleton } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { formatDateTime, lastVisitLabel, type Device, type Store } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { useT } from "@/lib/i18n/client";
import { useDashboard } from "../dashboard-context";
import { useNow } from "../use-now";

// « Aujourd'hui » → « aujourd'hui » au milieu d'une phrase (seule la première lettre change).
const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase() + text.slice(1);

export function DevicesView() {
  const t = useT("dashboard");
  const { onAuthError } = useDashboard();
  const devices = useApiData<Device[]>("/api/v1/dashboard/devices", onAuthError);
  const stores = useApiData<Store[]>("/api/v1/dashboard/stores", onAuthError);

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">{t("devices.title")}</h1>
        <p className="mt-1 text-muted">{t("devices.subtitle")}</p>
      </div>
      {devices.error || stores.error ? (
        <Alert>{errorText(devices.error ?? stores.error)}</Alert>
      ) : !devices.data || !stores.data ? (
        <div className="flex flex-col gap-6" aria-hidden>
          <Skeleton className="h-36 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      ) : (
        <>
          <PairDevice stores={stores.data} onPaired={devices.reload} />
          <DeviceList devices={devices.data} stores={stores.data} onChanged={devices.reload} />
          <StoreList stores={stores.data} onChanged={stores.reload} />
        </>
      )}
    </>
  );
}

// Code d'appairage : 10 minutes, montré une seule fois (stocké haché côté serveur).
function PairDevice({ stores, onPaired }: { stores: Store[]; onPaired: () => void }) {
  const t = useT("dashboard");
  const { readOnly, onAuthError } = useDashboard();
  const now = useNow(1000);
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const secondsLeft = code ? Math.max(0, Math.round((new Date(code.expiresAt).getTime() - now) / 1000)) : 0;

  async function create() {
    setLoading(true);
    setError(null);
    try {
      setCode(await api<{ code: string; expiresAt: string }>("/api/v1/dashboard/devices/pairing-codes", { method: "POST", body: { storeId } }));
    } catch (caught) {
      if (!onAuthError(caught)) setError(errorText(caught));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{t("devices.pairTitle")}</h2>
      {code && secondsLeft > 0 ? (
        <div className="flex animate-fade-up flex-col items-center gap-3 rounded-2xl bg-brand-soft p-6 text-center">
          <p className="text-sm text-muted">
            {t.rich("devices.pairInstructions", { b: (text) => <strong className="text-ink">{text}</strong> }, {
              url: `${typeof window === "undefined" ? "" : window.location.host}/counter`,
            })}
          </p>
          <p className="font-mono text-4xl font-bold tracking-[0.2em] text-brand select-all">{code.code}</p>
          <p className="text-sm text-muted tabular-nums">
            {t("devices.validFor", { min: Math.floor(secondsLeft / 60), sec: String(secondsLeft % 60).padStart(2, "0") })}
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              setCode(null);
              onPaired();
            }}
          >
            {t("devices.done")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          {stores.length > 1 && (
            <Field label={t("devices.store")}>
              <Select value={storeId} onChange={(e) => setStoreId(e.target.value)}>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Button onClick={create} loading={loading} disabled={readOnly || !storeId}>
            {code ? t("devices.codeExpired") : t("devices.createCode")}
          </Button>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
    </Card>
  );
}

function DeviceList({ devices, stores, onChanged }: { devices: Device[]; stores: Store[]; onChanged: () => void }) {
  const t = useT("dashboard");
  const active = devices.filter((d) => !d.revokedAt);
  const revoked = devices.filter((d) => d.revokedAt);
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-xl font-semibold">{t("devices.active")}</h2>
      <Card className="p-0">
        {active.length === 0 ? (
          <p className="p-5 text-sm text-muted">{t("devices.none")}</p>
        ) : (
          <ul className="divide-y divide-line">
            {active.map((d) => (
              <DeviceRow key={d.id} device={d} stores={stores} onChanged={onChanged} />
            ))}
          </ul>
        )}
      </Card>
      {revoked.length > 0 && (
        <details className="px-1 text-sm text-muted">
          <summary className="cursor-pointer py-1">{t("devices.revokedList", { count: revoked.length })}</summary>
          <ul className="mt-1 flex flex-col gap-1">
            {revoked.map((d) => (
              <li key={d.id}>
                {t("devices.revokedOn", { name: d.label ?? t("devices.unnamed"), date: formatDateTime(d.revokedAt, t.locale) })}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function DeviceRow({ device, stores, onChanged }: { device: Device; stores: Store[]; onChanged: () => void }) {
  const t = useT("dashboard");
  const common = useT("common");
  const { readOnly, onAuthError } = useDashboard();
  const now = useNow();
  const [label, setLabel] = useState(device.label ?? "");
  const [mode, setMode] = useState<"view" | "rename" | "revoke">("view");
  const stand = device.kind === "nfc_stand";
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function patch(body: { label?: string; revoked?: true }) {
    setLoading(true);
    setError(null);
    try {
      await api("/api/v1/dashboard/devices", { method: "PATCH", body: { id: device.id, ...body } });
      setMode("view");
      onChanged();
    } catch (caught) {
      if (!onAuthError(caught)) setError(errorText(caught));
    } finally {
      setLoading(false);
    }
  }

  const store = stores.find((s) => s.id === device.storeId);
  return (
    <li className="flex flex-col gap-3 px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-fill text-muted">
          {stand ? <NfcIcon className="size-5" /> : <TabletIcon className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{device.label ?? t(stand ? "devices.nfcUnnamed" : "devices.unnamedDevice")}</p>
          <p className="text-sm text-muted">
            {stores.length > 1 && store ? `${store.name} · ` : ""}
            {t("devices.lastActivity", { when: device.lastSeenAt ? lowerFirst(lastVisitLabel(device.lastSeenAt, now, common)) : t("devices.never") })}
          </p>
        </div>
        {mode === "view" && (
          <div className="flex gap-1">
            <Button variant="ghost" onClick={() => setMode("rename")} disabled={readOnly}>
              {t("actions.rename")}
            </Button>
            <Button variant="ghost" onClick={() => setMode("revoke")} className="text-danger hover:bg-danger-soft">
              {t("devices.revoke")}
            </Button>
          </div>
        )}
      </div>
      {mode === "rename" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void patch({ label });
          }}
          className="flex animate-fade-up gap-2"
        >
          <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} className="flex-1" autoFocus />
          <Button type="submit" loading={loading} disabled={!label.trim()}>
            {t("actions.save")}
          </Button>
          <Button variant="ghost" onClick={() => setMode("view")}>
            {t("actions.cancel")}
          </Button>
        </form>
      )}
      {mode === "revoke" && (
        // Définitif : confirmation sur place, à côté de l'appareil concerné.
        <div className="flex animate-fade-up flex-wrap items-center gap-2 rounded-xl bg-danger-soft p-3">
          <p className="flex-1 text-sm text-danger">{t(stand ? "devices.nfcRevokeConfirm" : "devices.revokeConfirm")}</p>
          <Button variant="secondary" onClick={() => setMode("view")} disabled={loading}>
            {t("actions.cancel")}
          </Button>
          <Button variant="danger" onClick={() => patch({ revoked: true })} loading={loading}>
            {t("devices.revoke")}
          </Button>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
    </li>
  );
}

function StoreList({ stores, onChanged }: { stores: Store[]; onChanged: () => void }) {
  const t = useT("dashboard");
  const { readOnly } = useDashboard();
  const [adding, setAdding] = useState(false);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 className="text-xl font-semibold">{t("devices.stores")}</h2>
        {!adding && (
          <Button variant="ghost" onClick={() => setAdding(true)} disabled={readOnly}>
            {t("devices.addStore")}
          </Button>
        )}
      </div>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {stores.map((s) => (
            <StoreRow key={s.id} store={s} onChanged={onChanged} />
          ))}
        </ul>
        {adding && (
          <div className="border-t border-line p-4">
            <StoreForm
              onCancel={() => setAdding(false)}
              onSaved={() => {
                setAdding(false);
                onChanged();
              }}
            />
          </div>
        )}
      </Card>
    </section>
  );
}

function StoreRow({ store, onChanged }: { store: Store; onChanged: () => void }) {
  const t = useT("dashboard");
  const { readOnly } = useDashboard();
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <li className="p-4">
        <StoreForm
          store={store}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onChanged();
          }}
        />
      </li>
    );
  }
  return (
    <li className="flex items-center justify-between gap-3 px-5 py-4">
      <div>
        <p className="font-semibold">{store.name}</p>
        <p className="text-sm text-muted">{store.address ?? t("devices.noAddress")}</p>
        {store.lat !== null && store.lng !== null && <p className="mt-0.5 text-xs font-medium text-success">{t("devices.nearbyOn")}</p>}
      </div>
      <Button variant="ghost" onClick={() => setEditing(true)} disabled={readOnly}>
        {t("actions.edit")}
      </Button>
    </li>
  );
}

function StoreForm({ store, onCancel, onSaved }: { store?: Store; onCancel: () => void; onSaved: () => void }) {
  const t = useT("dashboard");
  const { onAuthError } = useDashboard();
  const [name, setName] = useState(store?.name ?? "");
  const [address, setAddress] = useState(store?.address ?? "");
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(
    store?.lat != null && store.lng != null ? { lat: store.lat, lng: store.lng } : null,
  );
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);

  // Position du téléphone du patron, sur place : 5 décimales (environ 1 m) suffisent.
  function locate() {
    if (!("geolocation" in navigator)) {
      setLocateError(true);
      return;
    }
    setLocating(true);
    setLocateError(false);
    navigator.geolocation.getCurrentPosition(
      (found) => {
        const round = (value: number) => Math.round(value * 100_000) / 100_000;
        setPosition({ lat: round(found.coords.latitude), lng: round(found.coords.longitude) });
        setLocating(false);
      },
      () => {
        setLocateError(true);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const body = { name, address: address.trim() || null, lat: position?.lat ?? null, lng: position?.lng ?? null };
      await api("/api/v1/dashboard/stores", { method: store ? "PATCH" : "POST", body: store ? { id: store.id, ...body } : body });
      onSaved();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex animate-fade-up flex-col gap-4 rounded-2xl bg-fill p-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("devices.name")} error={error?.fieldMessage("name")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
        </Field>
        <Field label={t("devices.address")} error={error?.fieldMessage("address")}>
          <Input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} autoComplete="street-address" />
        </Field>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t("devices.position")}</p>
        <p className="text-sm text-muted">{t("devices.positionHint")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={locate} loading={locating}>
            {position ? t("devices.relocate") : t("devices.locate")}
          </Button>
          {position && (
            <>
              <span className="text-sm text-success">{t("devices.located")}</span>
              <Button variant="ghost" onClick={() => setPosition(null)}>
                {t("devices.removePosition")}
              </Button>
            </>
          )}
        </div>
        {locateError && <Alert tone="warning">{t("devices.locateError")}</Alert>}
      </div>
      {error && !error.details.fields?.length && <Alert>{errorText(error)}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" loading={loading} disabled={!name.trim()}>
          {t("actions.save")}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t("actions.cancel")}
        </Button>
      </div>
    </form>
  );
}
