"use client";

// Widget Cloudflare Turnstile (anti-robot). Sans clé de site (développement), rien n'est affiché :
// le serveur ne vérifie pas non plus hors production sans clé secrète.
import { useEffect, useRef, useState, type ReactNode } from "react";

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_URL}"]`);
  return new Promise((resolve, reject) => {
    const script = existing ?? Object.assign(document.createElement("script"), { src: SCRIPT_URL, async: true, defer: true });
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => reject(new Error("Turnstile indisponible")));
    if (!existing) document.head.appendChild(script);
  });
}

export function Turnstile({ onToken }: { onToken: (token: string | null) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    if (!siteKey || !container.current) return;
    let widgetId: string | null = null;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !container.current || !window.turnstile) return;
        widgetId = window.turnstile.render(container.current, {
          sitekey: siteKey,
          language: "fr",
          callback: (token: string) => onToken(token),
          "expired-callback": () => onToken(null),
          "error-callback": () => onToken(null),
        });
      })
      .catch(() => onToken(null));
    return () => {
      cancelled = true;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [siteKey, onToken]);

  return siteKey ? <div ref={container} className="min-h-[65px]" /> : null;
}

// Défi anti-robot d'un formulaire : jeton courant, prêt ou non (toujours prêt sans clé de site, en
// développement), et nouveau défi après chaque envoi, car un jeton ne sert qu'une fois.
export function useHumanCheck(): { token: string | null; ready: boolean; renew: () => void; widget: ReactNode } {
  const [token, setToken] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const needed = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  return {
    token,
    ready: !needed || token !== null,
    renew: () => {
      setToken(null);
      setRound((n) => n + 1);
    },
    widget: <Turnstile key={round} onToken={setToken} />,
  };
}
