"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NfcIcon } from "@/components/icons";
import { Alert, Button } from "@/components/ui";
import { haptic } from "@/lib/client/haptics";
import { cardTagRecords, nfcErrorKind, nfcSupported, writeNfcTag, type NfcErrorKind } from "@/lib/client/nfc";
import { useT } from "@/lib/i18n/client";

type Phase = { name: "idle" } | { name: "writing" } | { name: "done" } | { name: "error"; kind: Exclude<NfcErrorKind, "aborted"> };

const noSubscribe = () => () => {};

// Carte ou porte-clés NFC pour un client (sans smartphone, ou plus rapide que le QR) : la tablette
// y écrit le même contenu que le QR de sa carte. Rien n'est enregistré côté serveur : perdre
// l'étiquette revient à perdre une carte imprimée. Fonctionne aussi hors ligne.
export function NfcCardWriter({ cardToken, firstName }: { cardToken: string; firstName: string }) {
  const t = useT("counter");
  const supported = useSyncExternalStore(noSubscribe, nfcSupported, () => false);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  if (!supported) return null;

  async function write() {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setPhase({ name: "writing" });
    try {
      await writeNfcTag(cardTagRecords(cardToken), current.signal);
      haptic("success");
      setPhase({ name: "done" });
    } catch (error) {
      const kind = nfcErrorKind(error);
      if (kind === "aborted") return;
      haptic("error");
      setPhase({ name: "error", kind });
    }
  }

  function cancel() {
    controller.current?.abort();
    setPhase({ name: "idle" });
  }

  if (phase.name === "writing") {
    return (
      <div className="flex animate-fade-up flex-col items-center gap-3 rounded-2xl bg-brand-soft p-5 text-center" role="status">
        <span className="flex size-14 animate-pulse items-center justify-center rounded-full bg-brand text-on-brand">
          <NfcIcon className="size-7" />
        </span>
        <p className="font-semibold">{t("nfc.writing")}</p>
        <Button variant="secondary" onClick={cancel}>
          {t("nfc.cancel")}
        </Button>
      </div>
    );
  }
  return (
    <section className="flex flex-col gap-2">
      {phase.name === "done" && <Alert tone="success">{t("nfc.written", { name: firstName })}</Alert>}
      {phase.name === "error" && <Alert tone="warning">{t(`nfc.errors.${phase.kind}`)}</Alert>}
      <Button variant="secondary" onClick={write}>
        <NfcIcon className="size-5" />
        {phase.name === "done" ? t("nfc.writeAnother") : phase.name === "error" ? t("nfc.retry") : t("nfc.write")}
      </Button>
      {phase.name === "idle" && <p className="px-1 text-center text-xs text-muted">{t("nfc.writeHint")}</p>}
    </section>
  );
}
