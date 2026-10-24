"use client";

// Lecteur NFC de la tablette (Web NFC, Chrome sur Android) : une carte ou un porte-clés NFC
// approché du dos de la tablette ouvre la carte du client, comme le QR devant la caméra.
// L'accès déjà accordé : la lecture démarre seule. Sinon il faut toucher « NFC » une fois (le
// navigateur exige un geste pour poser la question). Lecture suspendue quand l'onglet est caché.
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { nfcErrorKind, nfcPermission, nfcSupported, startNfcScan } from "@/lib/client/nfc";

export type NfcReaderState = "off" | "starting" | "on" | "denied" | "disabled" | "unsupported";

const noSubscribe = () => () => {};

export function useNfcReader(onTag: (texts: string[] | null) => void): { state: NfcReaderState; start: () => void } {
  const supported = useSyncExternalStore(noSubscribe, nfcSupported, () => false);
  const [wanted, setWanted] = useState(false);
  // Issue de la dernière tentative ; « en cours de démarrage » se déduit de `wanted`.
  const [result, setResult] = useState<"on" | "denied" | "disabled" | "unsupported" | null>(null);
  const handleTag = useEffectEvent((texts: string[] | null) => onTag(texts));

  useEffect(() => {
    if (!supported) return;
    let active = true;
    void nfcPermission().then((permission) => {
      if (active && permission === "granted") setWanted(true);
    });
    return () => {
      active = false;
    };
  }, [supported]);

  // Le geste qui a demandé la lecture reste valable quelques secondes : assez pour cet effet.
  useEffect(() => {
    if (!supported || !wanted) return;
    const controller = new AbortController();
    startNfcScan((texts) => handleTag(texts), controller.signal).then(
      () => setResult("on"),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const kind = nfcErrorKind(error);
        setResult(kind === "denied" || kind === "disabled" || kind === "unsupported" ? kind : null);
        setWanted(false);
      },
    );
    return () => controller.abort();
  }, [supported, wanted]);

  const state: NfcReaderState = !supported
    ? "unsupported"
    : wanted
      ? result === "on"
        ? "on"
        : "starting"
      : result === "on" || result === null
        ? "off"
        : result;
  return { state, start: () => setWanted(true) };
}
