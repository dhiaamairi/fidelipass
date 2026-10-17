// Téléphones dessinés en CSS (cadre, îlot, barre d'état) pour montrer FidéliPass tel que le
// client et l'employé le voient : la vraie carte de fidélité, et l'écran du comptoir.
// Le téléphone est dessiné à la taille d'un vrai écran (390 px), puis réduit d'un bloc par
// `zoom` (variable --phone-zoom posée par la page) : la carte garde ses proportions, sans texte
// tronqué. Purement décoratifs : masqués aux lecteurs d'écran, le texte voisin dit la même chose.
import type { ReactNode } from "react";
import { LoyaltyCard } from "@/components/loyalty-card";
import type { CardDesign } from "@/lib/card-design/schema";
import type { MiniCardData } from "./content";

// `cut` : seul le haut du téléphone est montré (la carte), coupé net comme une capture recadrée.
export function Phone({ children, className = "", tone = "light", cut = false }: { children: ReactNode; className?: string; tone?: "light" | "dark"; cut?: boolean }) {
  return (
    <div aria-hidden className={`pointer-events-none select-none ${cut ? "aspect-[13/20] overflow-hidden" : ""} ${className}`}>
      <div
        className="aspect-[9/19] w-[390px] rounded-[3.5rem] bg-zinc-950 p-[9px] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.6)] ring-1 ring-zinc-700/70"
        style={{ zoom: "var(--phone-zoom, 0.7)" }}
      >
        <div className={`relative flex h-full flex-col overflow-hidden rounded-[2.95rem] ${tone === "dark" ? "bg-black text-white" : "bg-[#f2f2f7] text-zinc-900"}`}>
          <div className="flex h-14 shrink-0 items-center justify-between px-9 pt-1 text-[16px] font-semibold tabular-nums">
            <span>9:41</span>
            <StatusIcons />
          </div>
          <span className="absolute top-3 left-1/2 h-[34px] w-[118px] -translate-x-1/2 rounded-full bg-black" />
          {children}
        </div>
      </div>
    </div>
  );
}

function StatusIcons() {
  return (
    <svg viewBox="0 0 54 12" className="h-[13px] w-auto" fill="currentColor">
      <rect x="0" y="7" width="3" height="5" rx="0.8" />
      <rect x="4.5" y="5" width="3" height="7" rx="0.8" />
      <rect x="9" y="2.5" width="3" height="9.5" rx="0.8" />
      <rect x="13.5" y="0" width="3" height="12" rx="0.8" />
      <path d="M27 2.2a9.5 9.5 0 0 1 6.6 2.7l-1.3 1.3A7.6 7.6 0 0 0 27 4.1a7.6 7.6 0 0 0-5.3 2.1l-1.3-1.3A9.5 9.5 0 0 1 27 2.2zm0 3.6a5.8 5.8 0 0 1 4 1.6L29.7 8.7A4 4 0 0 0 27 7.7a4 4 0 0 0-2.7 1l-1.3-1.3a5.8 5.8 0 0 1 4-1.6zm0 3.6c.6 0 1.1.2 1.5.6L27 11.5 25.5 10c.4-.4.9-.6 1.5-.6z" />
      <rect x="37.5" y="1" width="14" height="10" rx="2.6" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      <rect x="39" y="2.5" width="9.5" height="7" rx="1.4" />
      <path d="M52.6 4.5v3c.6-.2 1-.8 1-1.5s-.4-1.3-1-1.5z" opacity="0.45" />
    </svg>
  );
}

// La carte de fidélité d'un commerce d'exemple, telle qu'elle s'affiche dans le téléphone du client.
// Le design est résolu par l'appelant (templateDesign) : ce fichier n'embarque pas le catalogue des
// modèles, il peut donc servir dans un composant client.
export function WalletPhone({
  card,
  design,
  className = "",
  qr = true,
  cut = false,
  notice,
}: {
  card: MiniCardData;
  design: CardDesign;
  className?: string;
  qr?: boolean;
  cut?: boolean;
  notice?: ReactNode; // notification affichée au-dessus de la carte, dans une place de hauteur fixe
}) {
  return (
    <Phone className={className} cut={cut}>
      <div className="flex flex-1 flex-col px-4 pt-2">
        {notice !== undefined && <div className="relative mb-3 h-[132px] shrink-0">{notice}</div>}
        <LoyaltyCard
          merchantName={card.merchant}
          design={design}
          logoUrl={null}
          bannerUrl={null}
          state={card.state}
          rewardLabel={card.reward}
          firstName={card.firstName}
          qrCode={qr ? `fidelipass-exemple-${card.template}` : undefined}
        />
        <div className="mt-4 flex justify-center gap-2">
          <span className="size-2 rounded-full bg-zinc-500" />
          <span className="size-2 rounded-full bg-zinc-300" />
        </div>
      </div>
    </Phone>
  );
}

// Notification de l'écran de verrouillage (place `notice` de WalletPhone). Elle descend en
// apparaissant (simple fondu avec « Réduire les animations ») ; changer sa `key` la rejoue.
export function PhoneNotice({ app, header, body, now }: { app: string; header: string; body?: string; now: string }) {
  return (
    <div className="animate-notice-in rounded-[1.6rem] bg-white/85 p-4 text-zinc-900 shadow-[0_12px_32px_-10px_rgb(0_0_0/0.45)] ring-1 ring-black/5 backdrop-blur-xl">
      <div className="flex items-center gap-2 text-[13px] text-zinc-500">
        <span className="flex size-6 items-center justify-center rounded-md bg-[#3E2723] text-[12px] font-bold text-white">{app.slice(0, 1)}</span>
        <span className="font-medium tracking-wide uppercase">{app}</span>
        <span className="ml-auto">{now}</span>
      </div>
      <p className="mt-2 text-[17px] font-semibold">{header}</p>
      {body && <p className="text-[16px] leading-snug">{body}</p>}
    </div>
  );
}

export type CounterPhoneLabels = {
  label: string;
  staff: string;
  switch: string;
  customer: string;
  progress: string;
  added: string;
  undo: string;
  addStamp: string;
};

// L'écran du comptoir juste après un tampon : caméra, fiche de la cliente, « Annuler ». Textes
// fournis par la page (langue de la page) : ce fichier reste utilisable côté navigateur.
export function CounterPhone({ className = "", labels }: { className?: string; labels: CounterPhoneLabels }) {
  return (
    <Phone tone="dark" className={className}>
      <div className="flex items-center justify-between px-5 pb-3">
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">{labels.label}</p>
          <p className="text-[17px] font-semibold">{labels.staff}</p>
        </div>
        <span className="rounded-full bg-zinc-800 px-3.5 py-1.5 text-[13px] font-semibold">{labels.switch}</span>
      </div>
      <div className="relative mx-4 flex flex-1 items-center justify-center overflow-hidden rounded-3xl bg-[radial-gradient(circle_at_50%_40%,#3f3f46,#18181b_70%)]">
        <div className="relative size-36">
          <span className="absolute top-0 left-0 size-9 rounded-tl-2xl border-t-4 border-l-4 border-white" />
          <span className="absolute top-0 right-0 size-9 rounded-tr-2xl border-t-4 border-r-4 border-white" />
          <span className="absolute bottom-0 left-0 size-9 rounded-bl-2xl border-b-4 border-l-4 border-white" />
          <span className="absolute right-0 bottom-0 size-9 rounded-br-2xl border-r-4 border-b-4 border-white" />
        </div>
        <span className="absolute inset-x-10 top-1/2 h-[3px] rounded-full bg-emerald-400 shadow-[0_0_18px_4px_rgb(52_211_153/0.65)]" />
      </div>
      <div className="mt-4 rounded-t-[2rem] bg-zinc-900 px-5 pt-3 pb-9">
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-zinc-700" />
        <p className="text-2xl leading-tight font-semibold">{labels.customer}</p>
        <p className="text-sm text-zinc-400">{labels.progress}</p>
        <div className="mt-4 grid grid-cols-5 gap-2.5">
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={i}
              className={`flex aspect-square items-center justify-center rounded-full text-sm font-bold ${i < 3 ? "bg-[#82a9dd] text-[#0b1a2e]" : "ring-1 ring-zinc-700"}`}
            >
              {i < 3 ? "✓" : ""}
            </span>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-emerald-950/80 px-4 py-3 text-sm text-emerald-400">
          <span>{labels.added}</span>
          <span className="rounded-full bg-black/60 px-3 py-1 font-semibold text-white">{labels.undo}</span>
        </div>
        <div className="mt-4 flex h-14 items-center justify-center rounded-2xl bg-[#82a9dd] text-lg font-semibold text-[#0b1a2e]">{labels.addStamp}</div>
      </div>
    </Phone>
  );
}
