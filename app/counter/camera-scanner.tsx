"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type QrScanner from "qr-scanner";

// Caméra arrière + lecture du QR (qr-scanner : BarcodeDetector natif quand il existe, sinon un
// décodeur dans un worker, nécessaire sur iPhone). Chargée à la demande, jamais côté serveur.
export function CameraScanner({ onDecode }: { onDecode: (data: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const handleDecode = useEffectEvent((data: string) => onDecode(data));

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let scanner: QrScanner | null = null;
    let cancelled = false;
    void import("qr-scanner").then(({ default: Scanner }) => {
      if (cancelled) return;
      scanner = new Scanner(video, (result) => handleDecode(result.data), {
        returnDetailedScanResult: true,
        preferredCamera: "environment",
        maxScansPerSecond: 10,
      });
      scanner.start().catch(() => {
        if (!cancelled) setError("Caméra indisponible : autorisez l'accès à la caméra, ou utilisez la recherche par téléphone.");
      });
    });
    return () => {
      cancelled = true;
      scanner?.destroy();
    };
  }, []);

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-ink">
      <video ref={videoRef} className="size-full object-cover" muted playsInline />
      {error ? (
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-white">{error}</p>
      ) : (
        <div aria-hidden className="pointer-events-none absolute inset-[18%] rounded-2xl border-4 border-white/80" />
      )}
    </div>
  );
}
