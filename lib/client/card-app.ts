// Carte web installée (écran d'accueil) et notifications web, côté navigateur.

// Ouverte depuis l'écran d'accueil (Android : application installée ; iPhone : navigator.standalone).
export function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia("(display-mode: standalone)").matches;
}

// Notifications web possibles ici. iPhone : seulement depuis l'écran d'accueil (iOS 16.4 et plus).
export function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function registerCardWorker(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/card-sw.js", { scope: "/c/", updateViaCache: "none" });
  return navigator.serviceWorker.ready;
}

// Clé publique VAPID (base64 « URL ») → octets attendus par pushManager.subscribe.
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

// Jeton de reprise après le « # » (lib/auth/card-link.ts) : jamais envoyé au serveur avec l'adresse.
const RESUME_KEY = "k";

export function resumeHash(token: string): string {
  return `#${RESUME_KEY}=${encodeURIComponent(token)}`;
}

export function resumeTokenFromHash(hash: string): string | null {
  const value = new URLSearchParams(hash.replace(/^#/, "")).get(RESUME_KEY);
  return value && value.length <= 1000 ? value : null;
}
