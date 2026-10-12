"use client";

// Mot du grand titre qui change toutes les 2,4 s (« … pour les barbiers », « … pour les cafés »).
// Les lecteurs d'écran lisent une phrase stable ; avec « Réduire les animations », le premier mot
// reste affiché.
import { useEffect, useState } from "react";

export function RotatingWord({ words, label, className = "" }: { words: string[]; label: string; className?: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (words.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % words.length), 2400);
    return () => window.clearInterval(timer);
  }, [words.length]);

  return (
    <span className={className}>
      <span className="sr-only">{label}</span>
      <span key={index} aria-hidden className="word-in inline-block">
        {words[index]}
      </span>
    </span>
  );
}
