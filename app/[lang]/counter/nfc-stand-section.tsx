"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { NfcIcon } from "@/components/icons";
import { Alert, Button, Skeleton } from "@/components/ui";
import { errorText } from "@/lib/client/api";
import { counterApi } from "@/lib/client/counter";
import { haptic } from "@/lib/client/haptics";
import { nfcErrorKind, nfcSupported, standTagRecords, writeNfcTag, type NfcErrorKind } from "@/lib/client/nfc";
import { useT } from "@/lib/i18n/client";
import { useIdempotencyKey } from "./use-idempotency-key";

type WritePhase = { name: "idle" } | { name: "writing" } | { name: "done" } | { name: "error"; kind: Exclude<NfcErrorKind, "aborted"> };

type StandLink = { path: string; url: string | null };

const noSubscribe = () => () => {};

// Présentoir NFC de la boutique, sous le QR client : une seule fenêtre pour tout ce que le client
// fait avec son téléphone (scanner le QR ou toucher l'autocollant). La tablette crée le présentoir
// et écrit l'autocollant elle-même (Chrome sur Android) ; ailleurs, le lien se recopie dans une
// application NFC. Toujours le même lien : un autocollant abîmé se réécrit à l'identique.
export function NfcStandSection({ onAuthError }: { onAuthError: (error: unknown) => boolean }) {
  const t = useT("counter");
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const supported = useSyncExternalStore(noSubscribe, nfcSupported, () => false);
  // Présentoir de la boutique (undefined : chargement) ; l'adresse vient du serveur (site officiel).
  const [stand, setStand] = useState<StandLink | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [phase, setPhase] = useState<WritePhase>({ name: "idle" });
  const [copied, setCopied] = useState(false);
  const createKey = useIdempotencyKey();
  const controller = useRef<AbortController | null>(null);

  function showError(caught: unknown) {
    if (!onAuthError(caught)) setError(errorText(caught));
  }
  const onLoadError = useEffectEvent((caught: unknown) => showError(caught));
  useEffect(() => {
    let active = true;
    counterApi<StandLink | { path: null; url: null }>("/api/v1/counter/nfc-stand").then(
      (found) => active && setStand(found.path ? found : null),
      (caught: unknown) => active && onLoadError(caught),
    );
    return () => {
      active = false;
      controller.current?.abort();
    };
  }, []);

  async function create() {
    setCreating(true);
    setError(null);
    try {
      setStand(await createKey.run((idempotencyKey) => counterApi<StandLink>("/api/v1/counter/nfc-stand", { method: "POST", idempotencyKey })));
    } catch (caught) {
      showError(caught);
    } finally {
      setCreating(false);
    }
  }

  async function write(url: string) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setPhase({ name: "writing" });
    try {
      await writeNfcTag(standTagRecords(url), current.signal);
      haptic("success");
      setPhase({ name: "done" });
    } catch (caught) {
      const kind = nfcErrorKind(caught);
      if (kind === "aborted") return;
      haptic("error");
      setPhase({ name: "error", kind });
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // presse-papiers refusé : le lien reste sélectionnable à la main
    }
  }

  const url = stand ? (stand.url ?? (origin ? `${origin}${stand.path}` : null)) : null;
  return (
    <section className="flex w-full flex-col gap-3 rounded-2xl bg-fill p-4 text-left">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
          <NfcIcon className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold">{t("nfcStand.title")}</h3>
          <p className="text-sm text-muted">{t("nfcStand.text")}</p>
        </div>
      </div>
      {error ? (
        <Alert tone="warning">{error}</Alert>
      ) : stand === undefined ? (
        <Skeleton className="h-11 w-full rounded-xl" />
      ) : !url ? (
        <Button onClick={create} loading={creating}>
          {t("nfcStand.create")}
        </Button>
      ) : phase.name === "writing" ? (
        <div className="flex animate-fade-up flex-col items-center gap-3 py-2 text-center" role="status">
          <span className="flex size-14 animate-pulse items-center justify-center rounded-full bg-brand text-on-brand">
            <NfcIcon className="size-7" />
          </span>
          <p className="font-semibold">{t("nfcStand.writing")}</p>
          <Button
            variant="secondary"
            onClick={() => {
              controller.current?.abort();
              setPhase({ name: "idle" });
            }}
          >
            {t("nfc.cancel")}
          </Button>
        </div>
      ) : supported ? (
        <>
          {phase.name === "done" && <Alert tone="success">{t("nfcStand.written")}</Alert>}
          {phase.name === "error" && <Alert tone="warning">{t(`nfcStand.errors.${phase.kind}`)}</Alert>}
          <Button onClick={() => write(url)}>
            <NfcIcon className="size-5" />
            {phase.name === "idle" ? t("nfcStand.write") : t("nfcStand.writeAgain")}
          </Button>
          <p className="text-xs text-muted">{t("nfcStand.tagHint")}</p>
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm">{t("nfcStand.noWebNfc")}</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 rounded-xl bg-surface px-3 py-2.5 text-xs break-all select-all">{url}</code>
            <Button variant="secondary" onClick={() => copy(url)}>
              {copied ? t("nfcStand.copied") : t("nfcStand.copy")}
            </Button>
          </div>
          <p className="text-xs text-muted">{t("nfcStand.tagHint")}</p>
        </div>
      )}
    </section>
  );
}
