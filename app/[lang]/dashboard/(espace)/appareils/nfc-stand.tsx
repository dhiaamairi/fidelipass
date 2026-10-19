"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NfcIcon } from "@/components/icons";
import { Alert, Button, Card, Field, Select } from "@/components/ui";
import { api, errorText } from "@/lib/client/api";
import { hasFeature, type Store } from "@/lib/client/dashboard";
import { haptic } from "@/lib/client/haptics";
import { nfcErrorKind, nfcSupported, standTagRecords, writeNfcTag, type NfcErrorKind } from "@/lib/client/nfc";
import { useT } from "@/lib/i18n/client";
import { useDashboard } from "../dashboard-context";
import { ProNotice } from "../pro-notice";

const noSubscribe = () => () => {};

// Présentoir NFC (offre Pro) : un autocollant au comptoir, que le client touche avec son téléphone.
// Le patron le crée ici, puis l'écrit depuis ce téléphone (Chrome sur Android) ou avec une
// application NFC (iPhone, ordinateur : le navigateur ne sait pas écrire en NFC).
export function NfcStandSetup({ stores, onCreated }: { stores: Store[]; onCreated: () => void }) {
  const t = useT("dashboard");
  const { account, readOnly, onAuthError } = useDashboard();
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const [created, setCreated] = useState<{ id: string; path: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!hasFeature(account, "counter_qr")) {
    return <ProNotice title={t("devices.nfcProTitle")}>{t("devices.nfcProText")}</ProNotice>;
  }

  async function create() {
    setLoading(true);
    setError(null);
    try {
      setCreated(await api<{ id: string; path: string }>("/api/v1/dashboard/devices/nfc-stands", { method: "POST", body: { storeId } }));
    } catch (caught) {
      if (!onAuthError(caught)) setError(errorText(caught));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <NfcIcon className="size-5" />
        </span>
        <div>
          <h2 className="text-xl font-semibold">{t("devices.nfcTitle")}</h2>
          <p className="mt-1 text-sm text-muted">{t("devices.nfcIntro")}</p>
        </div>
      </div>
      {created ? (
        <div className="flex animate-fade-up flex-col gap-3">
          <NfcStandWriter path={created.path} />
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => {
              setCreated(null);
              onCreated();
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
            {t("devices.nfcCreate")}
          </Button>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
    </Card>
  );
}

type WritePhase = { name: "idle" } | { name: "writing" } | { name: "done" } | { name: "error"; kind: Exclude<NfcErrorKind, "aborted"> };

// Lien du présentoir : écrit sur l'autocollant depuis ce navigateur s'il le peut, sinon à recopier
// dans une application NFC. Toujours le même lien pour un présentoir (réécrire = même contenu).
export function NfcStandWriter({ path }: { path: string }) {
  const t = useT("dashboard");
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const supported = useSyncExternalStore(noSubscribe, nfcSupported, () => false);
  const [phase, setPhase] = useState<WritePhase>({ name: "idle" });
  const [copied, setCopied] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const url = `${origin}${path}`;

  async function write() {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setPhase({ name: "writing" });
    try {
      await writeNfcTag(standTagRecords(url), current.signal);
      haptic("success");
      setPhase({ name: "done" });
    } catch (error) {
      const kind = nfcErrorKind(error);
      if (kind === "aborted") return;
      haptic("error");
      setPhase({ name: "error", kind });
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // presse-papiers refusé : le lien reste sélectionnable à la main
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-fill p-4">
      {supported ? (
        phase.name === "writing" ? (
          <div className="flex flex-col items-center gap-3 py-2 text-center" role="status">
            <span className="flex size-14 animate-pulse items-center justify-center rounded-full bg-brand text-on-brand">
              <NfcIcon className="size-7" />
            </span>
            <p className="font-semibold">{t("devices.nfcWriting")}</p>
            <Button
              variant="secondary"
              onClick={() => {
                controller.current?.abort();
                setPhase({ name: "idle" });
              }}
            >
              {t("actions.cancel")}
            </Button>
          </div>
        ) : (
          <>
            {phase.name === "done" && <Alert tone="success">{t("devices.nfcWritten")}</Alert>}
            {phase.name === "error" && <Alert tone="warning">{t(`devices.nfcErrors.${phase.kind}`)}</Alert>}
            <Button onClick={write} className="self-start">
              <NfcIcon className="size-5" />
              {phase.name === "idle" ? t("devices.nfcWrite") : t("devices.nfcWriteAgain")}
            </Button>
          </>
        )
      ) : (
        <p className="text-sm">{t("devices.nfcNoWebNfc")}</p>
      )}
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">{t("devices.nfcLink")}</p>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 rounded-xl bg-surface px-3 py-2.5 text-sm break-all select-all">{url}</code>
          <Button variant="secondary" onClick={copy}>
            {copied ? t("devices.copied") : t("devices.copy")}
          </Button>
        </div>
        <p className="text-xs text-muted">{t("devices.nfcTagHint")}</p>
      </div>
    </div>
  );
}
