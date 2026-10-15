"use client";

// Aperçu en direct de la carte telle que le client la verra : carte web, Apple Wallet et Google
// Wallet. Même dessin des tampons que les images envoyées aux Wallet (lib/card-design) ; seule la
// mise en page change, à l'image de chaque application.
import { useState } from "react";
import { CardStrip, LoyaltyCard, QrCode } from "@/components/loyalty-card";
import { SegmentedControl } from "@/components/segmented-control";
import type { CardState } from "@/lib/card-design/render";
import type { CardDesign } from "@/lib/card-design/schema";
import { cardTexts } from "@/lib/card-design/texts";
import { googleTextColor } from "@/lib/client/card-editor";

export type PreviewProps = {
  design: CardDesign;
  merchantName: string;
  programName: string;
  rewardLabel: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  backdropUrl: string | null;
  state: CardState;
  firstName: string;
};

type Target = "web" | "apple" | "google";
const TARGETS = [
  { value: "web" as const, label: "Carte web" },
  { value: "apple" as const, label: "Apple" },
  { value: "google" as const, label: "Google" },
];
const SAMPLE_QR = "fp:apercu-fidelipass"; // QR factice : la vraie carte porte le sien

export function CardPreviews(props: PreviewProps) {
  const [target, setTarget] = useState<Target>("web");
  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl label="Aperçu" options={TARGETS} value={target} onChange={setTarget} className="w-full" />
      <div key={target} className="animate-fade-up">
        {target === "web" && (
          <LoyaltyCard
            merchantName={props.merchantName}
            design={props.design}
            logoUrl={props.logoUrl}
            bannerUrl={props.bannerUrl}
            backdropUrl={props.backdropUrl}
            state={props.state}
            rewardLabel={props.rewardLabel}
            firstName={props.firstName}
            qrCode={SAMPLE_QR}
          />
        )}
        {target === "apple" && <ApplePreview {...props} />}
        {target === "google" && <GooglePreview {...props} />}
      </div>
      <p className="px-1 text-xs text-muted">
        {target === "web" && "La carte que le client garde dans son navigateur, sans application."}
        {target === "apple" &&
          "Le compteur s'affiche en haut à droite, les tampons dans le bandeau et les conditions au dos de la carte. Apple garde sa police et sa mise en page ; une photo de fond devient le bandeau."}
        {target === "google" &&
          "Google choisit seul la couleur du texte selon le fond. Les champs et les conditions s'affichent dans le détail de la carte ; une photo de fond devient la bannière."}
      </p>
    </div>
  );
}

// Carte « magasin » d'Apple Wallet : logo et nom en haut à gauche, compteur à droite, bandeau,
// deux champs, puis le QR code sur fond blanc.
function ApplePreview(props: PreviewProps) {
  const { design } = props;
  const { colors } = design;
  const texts = cardTexts(design, { ...props.state, rewardLabel: props.rewardLabel, firstName: props.firstName });
  const showName = design.logo.showName || !props.logoUrl;
  return (
    <div className="overflow-hidden rounded-[14px] shadow-[var(--elevation-raised)]" style={{ backgroundColor: colors.background, color: colors.text }}>
      <div className="flex h-[3.75rem] items-center justify-between gap-3 px-3">
        <div className="flex min-w-0 items-center gap-2">
          {props.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={props.logoUrl} alt="" className="max-h-9 max-w-28 object-contain" />
          )}
          {showName && <p className="truncate text-[15px] font-semibold">{props.merchantName}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[10px] font-semibold tracking-wide" style={{ color: colors.label }}>
            {texts.header.label}
          </p>
          <p className="text-lg leading-tight tabular-nums">{texts.header.value}</p>
        </div>
      </div>
      <CardStrip design={design} state={props.state} logoUrl={props.logoUrl} bannerUrl={props.bannerUrl} backdropUrl={props.backdropUrl} />
      {/* Champs secondaires et auxiliaires : une seule ligne sous le bandeau, quatre au plus. */}
      <div className="grid min-h-14 gap-3 px-3 pt-2.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, texts.fields.length)}, minmax(0, 1fr))` }}>
        {texts.fields.map((field, i) => (
          <div key={field.key} className={`min-w-0 ${i > 0 && i === texts.fields.length - 1 ? "text-right" : ""}`}>
            <p className="truncate text-[10px] font-semibold tracking-wide" style={{ color: colors.label }}>
              {field.label}
            </p>
            <p className={`truncate ${texts.fields.length > 2 ? "text-[13px]" : "text-[15px]"}`}>{field.value}</p>
          </div>
        ))}
      </div>
      <div className="flex justify-center px-3 pt-6 pb-5">
        <div className="w-32">
          <QrCode value={SAMPLE_QR} label="QR code de la carte (exemple)" />
        </div>
      </div>
    </div>
  );
}

// Carte de fidélité Google Wallet : logo rond et nom du commerce, nom du programme, solde et
// objectif, QR code, puis la bannière (heroImage) en bas de la carte.
function GooglePreview(props: PreviewProps) {
  const { design } = props;
  const background = design.colors.background;
  const ink = googleTextColor(background);
  const texts = cardTexts(design, { ...props.state, rewardLabel: props.rewardLabel, firstName: props.firstName });
  return (
    <div className="overflow-hidden rounded-[20px] shadow-[var(--elevation-raised)]" style={{ backgroundColor: background, color: ink }}>
      <div className="flex items-center gap-2.5 px-4 pt-4">
        <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ backgroundColor: props.logoUrl ? background : `${ink}26` }}>
          {props.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={props.logoUrl} alt="" className="size-[72%] object-contain" />
          ) : (
            <span className="text-sm font-bold">{props.merchantName.slice(0, 1).toUpperCase()}</span>
          )}
        </span>
        <p className="truncate text-sm font-medium">{props.merchantName}</p>
      </div>
      <p className="truncate px-4 pt-3 text-[22px] leading-tight">{props.programName}</p>
      <div className="grid grid-cols-2 gap-3 px-4 pt-4">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium opacity-80">{texts.header.label}</p>
          <p className="text-lg tabular-nums">{props.state.balance}</p>
        </div>
        <div className="min-w-0 text-right">
          <p className="text-[11px] font-medium opacity-80">OBJECTIF</p>
          <p className="text-lg tabular-nums">{props.state.goal}</p>
        </div>
      </div>
      <div className="flex justify-center px-4 py-5">
        <div className="w-36">
          <QrCode value={SAMPLE_QR} label="QR code de la carte (exemple)" />
        </div>
      </div>
      <CardStrip design={design} state={props.state} logoUrl={props.logoUrl} bannerUrl={props.bannerUrl} backdropUrl={props.backdropUrl} className="aspect-[1032/338]" />
    </div>
  );
}
