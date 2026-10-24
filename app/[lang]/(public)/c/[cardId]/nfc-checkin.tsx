"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NfcIcon } from "@/components/icons";
import { Alert, Button } from "@/components/ui";
import type { Platform } from "@/lib/client/card";
import { haptic } from "@/lib/client/haptics";
import { nfcErrorKind, nfcSupported, standPathFromTag, startNfcScan, type NfcErrorKind } from "@/lib/client/nfc";
import { useT } from "@/lib/i18n/client";

type Phase = { name: "idle" } | { name: "scanning"; wrongTag: boolean } | { name: "error"; kind: Exclude<NfcErrorKind, "aborted"> };

const noSubscribe = () => () => {};

// Présentoir NFC du commerce : le client y valide son passage avec son téléphone.
// Chrome sur Android : lecture depuis cette page (Web NFC), la demande part avec le cookie de la
// carte. Ailleurs : le téléphone ouvre lui-même le lien du présentoir (iPhone XS et plus récents,
// Android) ; on dit seulement comment faire.
export function NfcCheckin({ merchantName, platform }: { merchantName: string; platform: Platform }) {
  const t = useT("public");
  const router = useRouter();
  const supported = useSyncExternalStore(noSubscribe, nfcSupported, () => false);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  if (!supported) {
    if (platform === "other") return null;
    return (
      <p className="flex items-center gap-3 rounded-2xl bg-fill p-4 text-sm">
        <NfcIcon className="size-6 shrink-0 text-brand" />
        {t(platform === "ios" ? "card.nfcIphone" : "card.nfcAndroid", { merchant: merchantName })}
      </p>
    );
  }

  async function scan() {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setPhase({ name: "scanning", wrongTag: false });
    try {
      await startNfcScan((texts) => {
        const path = texts && standPathFromTag(texts);
        if (!path) {
          haptic("error");
          setPhase({ name: "scanning", wrongTag: true });
          return;
        }
        haptic("success");
        current.abort();
        router.push(path);
      }, current.signal);
    } catch (error) {
      const kind = nfcErrorKind(error);
      if (kind === "aborted") return;
      setPhase({ name: "error", kind });
    }
  }

  function cancel() {
    controller.current?.abort();
    setPhase({ name: "idle" });
  }

  if (phase.name === "scanning") {
    return (
      <div className="flex animate-fade-up flex-col items-center gap-3 rounded-2xl bg-brand-soft p-5 text-center" role="status">
        <span className="flex size-14 animate-pulse items-center justify-center rounded-full bg-brand text-on-brand">
          <NfcIcon className="size-7" />
        </span>
        <p className="font-semibold">{t("card.nfcScanning", { merchant: merchantName })}</p>
        {phase.wrongTag && <p className="text-sm text-danger">{t("card.nfcNotStand", { merchant: merchantName })}</p>}
        <Button variant="secondary" onClick={cancel}>
          {t("card.cancel")}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {phase.name === "error" && <Alert tone="warning">{t(`card.nfcErrors.${phase.kind}`)}</Alert>}
      <Button size="lg" variant="secondary" className="rounded-full" onClick={scan}>
        <NfcIcon className="size-6" />
        {t("card.nfcButton")}
      </Button>
    </div>
  );
}
