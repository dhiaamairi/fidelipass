"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type QrScanner from "qr-scanner";
import { useT } from "@/lib/i18n/client";

const CORNERS = [
  "top-0 left-0 rounded-tl-[28px] border-t-4 border-l-4",
  "top-0 right-0 rounded-tr-[28px] border-t-4 border-r-4",
  "bottom-0 left-0 rounded-bl-[28px] border-b-4 border-l-4",
  "bottom-0 right-0 rounded-br-[28px] border-b-4 border-r-4",
];

// Caméra arrière plein écran + lecture du QR (qr-scanner : BarcodeDetector natif quand il existe,
// sinon un décodeur dans un worker, nécessaire sur iPhone). Chargée à la demande, jamais côté
// serveur. En pause quand une feuille couvre l'écran.
export function CameraScanner({
  onDecode,
  onUnavailable,
  paused,
}: {
  onDecode: (data: string) => void;
  onUnavailable: () => void;
  paused: boolean;
}) {
  const t = useT("counter");
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const pausedRef = useRef(paused);
  const [unavailable, setUnavailable] = useState(false);
  const handleDecode = useEffectEvent((data: string) => onDecode(data));
  const handleUnavailable = useEffectEvent(() => onUnavailable());

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    void import("qr-scanner").then(({ default: Scanner }) => {
      if (cancelled) return;
      const scanner = new Scanner(video, (result) => handleDecode(result.data), {
        returnDetailedScanResult: true,
        preferredCamera: "environment",
        maxScansPerSecond: 10,
      });
      scannerRef.current = scanner;
      scanner
        .start()
        .then(() => {
          if (pausedRef.current) void scanner.pause();
        })
        .catch(() => {
          if (cancelled) return;
          setUnavailable(true);
          handleUnavailable();
        });
    });
    return () => {
      cancelled = true;
      scannerRef.current?.destroy();
      scannerRef.current = null;
    };
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    const scanner = scannerRef.current;
    if (!scanner) return;
    if (paused) void scanner.pause();
    else void scanner.start().catch(() => {});
  }, [paused]);

  return (
    <div className="absolute inset-0">
      <video ref={videoRef} className="size-full object-cover" muted playsInline />
      {unavailable ? (
        <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-10 text-center text-lg text-white/85">{t("camera.unavailable")}</p>
      ) : (
        <div aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[min(66vw,46vh)] -translate-x-1/2 -translate-y-1/2">
          {CORNERS.map((corner) => (
            <span key={corner} className={`absolute size-14 border-white/90 ${corner}`} />
          ))}
        </div>
      )}
    </div>
  );
}
