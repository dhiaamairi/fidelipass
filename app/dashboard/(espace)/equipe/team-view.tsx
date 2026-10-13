"use client";

import { useState, type FormEvent } from "react";
import { Alert, Badge, Button, Card, Field, Input, Select, Skeleton } from "@/components/ui";
import { api, ApiClientError, errorText } from "@/lib/client/api";
import { ROLE_LABELS, type StaffMember, type StaffRole, type Store } from "@/lib/client/dashboard";
import { useApiData } from "@/lib/client/use-api-data";
import { pinError } from "@/lib/client/validation";
import { useDashboard } from "../dashboard-context";
import { ProNotice } from "../pro-notice";

const ROLES: StaffRole[] = ["staff", "manager", "owner"];
const ROLE_HINTS: Record<StaffRole, string> = {
  staff: "Ajoute des tampons, annule ses erreurs dans les 5 minutes.",
  manager: "Peut aussi annuler n'importe quelle opération.",
  owner: "Votre propre PIN, pour servir au comptoir.",
};

export function TeamView() {
  const { account, onAuthError } = useDashboard();
  const staff = useApiData<StaffMember[]>("/api/v1/dashboard/staff", onAuthError);
  const stores = useApiData<Store[]>("/api/v1/dashboard/stores", onAuthError);

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold">Équipe</h1>
        <p className="mt-1 text-muted">Chaque employé a son code PIN à 4 chiffres : ses opérations au comptoir sont signées de son nom.</p>
      </div>
      {staff.error || stores.error ? (
        <Alert>{errorText(staff.error ?? stores.error)}</Alert>
      ) : !staff.data || !stores.data ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]" aria-hidden>
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
          <Card className="min-w-0 p-0">
            {staff.data.length === 0 ? (
              <p className="p-5 text-muted">Aucun employé pour l&apos;instant.</p>
            ) : (
              <ul className="divide-y divide-line">
                {staff.data.map((member) => (
                  <StaffRow key={member.id} member={member} stores={stores.data ?? []} onChanged={staff.reload} />
                ))}
              </ul>
            )}
          </Card>
          <div className="flex flex-col gap-4">
            {account.staffLimit !== null && staff.data.filter((m) => m.active).length >= account.staffLimit ? (
              <ProNotice title={`${account.staffLimit} employés actifs : la limite de l'offre Essentiel`}>
                Désactivez un employé pour en ajouter un autre, ou passez à l&apos;offre Pro : employés illimités.
              </ProNotice>
            ) : (
              <AddStaff stores={stores.data} onAdded={staff.reload} />
            )}
            {account.staffLimit !== null && (
              <p className="px-1 text-xs text-muted">
                Offre Essentiel : {account.staffLimit} employés actifs au plus ({staff.data.filter((m) => m.active).length} aujourd&apos;hui).
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function StaffRow({ member, stores, onChanged }: { member: StaffMember; stores: Store[]; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const storeName = member.storeId ? (stores.find((s) => s.id === member.storeId)?.name ?? "Boutique supprimée") : "Toutes les boutiques";
  return (
    <li className="flex flex-col gap-3 px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <div className={member.active ? "" : "text-muted"}>
          <p className="flex items-center gap-2 font-semibold">
            {member.name} {!member.active && <Badge>Désactivé</Badge>}
          </p>
          <p className="text-sm text-muted">
            {ROLE_LABELS[member.role]}
            {stores.length > 1 ? ` · ${storeName}` : ""}
          </p>
        </div>
        {!editing && (
          <Button variant="ghost" onClick={() => setEditing(true)}>
            Modifier
          </Button>
        )}
      </div>
      {editing && (
        <EditStaff
          member={member}
          stores={stores}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onChanged();
          }}
        />
      )}
    </li>
  );
}

function useSubmit(onDone: () => void) {
  const { onAuthError } = useDashboard();
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(false);
  async function run(request: () => Promise<unknown>) {
    setLoading(true);
    setError(null);
    try {
      await request();
      onDone();
    } catch (caught) {
      if (onAuthError(caught)) return;
      setError(caught instanceof ApiClientError ? caught : new ApiClientError(0, "UNKNOWN", errorText(caught)));
    } finally {
      setLoading(false);
    }
  }
  return { error, loading, run };
}

function EditStaff({ member, stores, onClose, onSaved }: { member: StaffMember; stores: Store[]; onClose: () => void; onSaved: () => void }) {
  const { readOnly } = useDashboard();
  const [name, setName] = useState(member.name);
  const [role, setRole] = useState<StaffRole>(member.role);
  const [storeId, setStoreId] = useState(member.storeId ?? "");
  const [pin, setPin] = useState("");
  const { error, loading, run } = useSubmit(onSaved);
  const pinIssue = pin ? pinError(pin) : null;

  function patch(body: Record<string, unknown>) {
    return run(() => api("/api/v1/dashboard/staff", { method: "PATCH", body: { id: member.id, ...body } }));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    void patch({ name, role, storeId: storeId || null, ...(pin ? { pin } : {}) });
  }

  return (
    <form onSubmit={save} className="flex animate-fade-up flex-col gap-4 rounded-2xl bg-fill p-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom" error={error?.fieldMessage("name")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} disabled={readOnly} />
        </Field>
        <RoleSelect value={role} onChange={setRole} disabled={readOnly} />
        {stores.length > 1 && <StoreSelect stores={stores} value={storeId} onChange={setStoreId} disabled={readOnly} />}
        <Field label="Nouveau PIN" hint={member.active ? "Laisser vide pour garder l'actuel." : "Obligatoire pour réactiver."} error={error?.fieldMessage("pin") ?? pinIssue}>
          <PinInput value={pin} onChange={setPin} invalid={Boolean(pinIssue)} disabled={readOnly} />
        </Field>
      </div>
      {error && !error.details.fields?.length && <Alert>{errorText(error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={loading} disabled={readOnly || !name.trim() || Boolean(pinIssue)}>
          Enregistrer
        </Button>
        {member.active ? (
          <Button variant="secondary" onClick={() => patch({ active: false })} disabled={readOnly || loading}>
            Désactiver
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => patch({ active: true, pin })} disabled={readOnly || loading || pin.length !== 4}>
            Réactiver avec ce PIN
          </Button>
        )}
        <Button variant="ghost" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </form>
  );
}

function AddStaff({ stores, onAdded }: { stores: Store[]; onAdded: () => void }) {
  const { readOnly } = useDashboard();
  const [name, setName] = useState("");
  const [role, setRole] = useState<StaffRole>("staff");
  const [storeId, setStoreId] = useState("");
  const [pin, setPin] = useState("");
  const [pinTouched, setPinTouched] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const { error, loading, run } = useSubmit(() => {
    setAdded(name.trim());
    setName("");
    setPin("");
    setPinTouched(false);
    onAdded();
  });
  const pinIssue = pinTouched ? pinError(pin) : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    setAdded(null);
    void run(() => api("/api/v1/dashboard/staff", { method: "POST", body: { name, role, storeId: storeId || null, pin } }));
  }

  return (
    <Card className="min-w-0 lg:self-start">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <h2 className="text-xl font-semibold">Ajouter un employé</h2>
        <Field label="Nom" error={error?.fieldMessage("name")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Lina" disabled={readOnly} />
        </Field>
        <RoleSelect value={role} onChange={setRole} disabled={readOnly} />
        {stores.length > 1 && <StoreSelect stores={stores} value={storeId} onChange={setStoreId} disabled={readOnly} />}
        <Field label="Code PIN (4 chiffres)" hint="Communiquez-le à l'employé de vive voix." error={error?.fieldMessage("pin") ?? pinIssue}>
          <PinInput value={pin} onChange={setPin} onBlur={() => setPinTouched(true)} invalid={Boolean(pinIssue)} disabled={readOnly} />
        </Field>
        {error && !error.details.fields?.length && <Alert>{errorText(error)}</Alert>}
        {added && <Alert tone="success">{added} peut maintenant se connecter au comptoir avec son PIN.</Alert>}
        <Button type="submit" loading={loading} disabled={readOnly || !name.trim() || Boolean(pinError(pin))}>
          Ajouter
        </Button>
      </form>
    </Card>
  );
}

function RoleSelect({ value, onChange, disabled }: { value: StaffRole; onChange: (role: StaffRole) => void; disabled: boolean }) {
  return (
    <Field label="Rôle" hint={ROLE_HINTS[value]}>
      <Select value={value} onChange={(e) => onChange(e.target.value as StaffRole)} disabled={disabled}>
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r]}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function StoreSelect({ stores, value, onChange, disabled }: { stores: Store[]; value: string; onChange: (id: string) => void; disabled: boolean }) {
  return (
    <Field label="Boutique">
      <Select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        <option value="">Toutes les boutiques</option>
        {stores.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function PinInput({
  value,
  onChange,
  onBlur,
  invalid,
  disabled,
}: {
  value: string;
  onChange: (pin: string) => void;
  onBlur?: () => void;
  invalid: boolean;
  disabled: boolean;
}) {
  return (
    <Input
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
      onBlur={onBlur}
      invalid={invalid}
      inputMode="numeric"
      autoComplete="off"
      maxLength={4}
      className="font-mono tracking-[0.4em]"
      disabled={disabled}
    />
  );
}
