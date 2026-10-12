"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { parseCardCode } from "@/lib/client/counter";
import { CameraScanner } from "./camera-scanner";
import type { ScreenProps } from "./counter-app";

// Écran d'attente du comptoir : le client présente le QR de sa carte (Wallet ou carte web).
export function ScanScreen({ navigate }: ScreenProps) {
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);

  function open(raw: string, method: "scan" | "scanner_usb") {
    if (done.current) return;
    const cardToken = parseCardCode(raw);
    if (!cardToken) {
      setError("Ce QR code n'est pas une carte de fidélité de ce commerce.");
      return;
    }
    done.current = true;
    navigator.vibrate?.(40);
    navigate({ name: "card", cardToken, method });
  }

  // Douchette USB ou Bluetooth : elle « tape » le contenu du QR puis Entrée, très vite.
  const onKey = useEffectEvent((event: KeyboardEvent, buffer: { text: string; last: number }) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    const now = performance.now();
    if (now - buffer.last > 100) buffer.text = "";
    buffer.last = now;
    if (event.key === "Enter") {
      if (buffer.text.length >= 16) open(buffer.text, "scanner_usb");
      buffer.text = "";
    } else if (event.key.length === 1) {
      buffer.text += event.key;
    }
  });
  useEffect(() => {
    const buffer = { text: "", last: 0 };
    const listener = (event: KeyboardEvent) => onKey(event, buffer);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <>
      <div className="text-center">
        <h1 className="text-xl font-bold">Scannez la carte du client</h1>
        <p className="text-sm text-muted">QR code de son Wallet ou de sa carte web.</p>
      </div>
      <CameraScanner onDecode={(data) => open(data, "scan")} />
      {error && <Alert tone="warning">{error}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" size="lg" onClick={() => navigate({ name: "phone" })}>
          Par téléphone
        </Button>
        <Button variant="secondary" size="lg" onClick={() => navigate({ name: "enroll" })}>
          Nouveau client
        </Button>
      </div>
    </>
  );
}
