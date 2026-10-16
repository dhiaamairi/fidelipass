"use client";

// Carte de fidélité au format d'une carte Wallet, aux couleurs du commerce : logo et compteur en
// haut, bandeau (photo ou dégradé) avec les tampons, deux champs, puis le QR code. Même dessin que
// les cartes Apple et Google (lib/card-design), pour l'inscription, la carte web et l'aperçu.
import { useState } from "react";
import { renderSVG } from "uqr";
import { bannerBackground, gradientCss } from "@/lib/card-design/banner";
import { stampArtPath } from "@/lib/card-design/library";
import { patternTree } from "@/lib/card-design/patterns";
import { stripTree, usesStampGrid, type CardState } from "@/lib/card-design/render";
import type { CardDesign } from "@/lib/card-design/schema";
import { cardTexts } from "@/lib/card-design/texts";
import { useT } from "@/lib/i18n/client";
import { SvgTree } from "./svg-tree";

type Props = {
  merchantName: string;
  design: CardDesign;
  logoUrl: string | null;
  bannerUrl: string | null; // photo de la bannière (bibliothèque ou commerce), déjà résolue
  state: CardState;
  rewardLabel: string;
  firstName?: string | null;
  qrCode?: string; // « fp:<jeton> » : seulement sur la carte du client
};

export function LoyaltyCard(props: Props) {
  const { design, state } = props;
  const { colors } = design;
  const t = useT("common");
  const texts = cardTexts(design, { ...state, rewardLabel: props.rewardLabel, firstName: props.firstName ?? null }, t);
  const showName = design.logo.showName || !props.logoUrl;

  return (
    <div className="relative overflow-hidden rounded-[22px] shadow-[var(--elevation-raised)]" style={{ backgroundColor: colors.background, color: colors.text }}>
      <div aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] ring-1 ring-black/5 ring-inset" />

      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {props.logoUrl ? (
            // Logo du commerce servi par FidéliPass : pas d'optimisation Next nécessaire.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={props.logoUrl} alt={showName ? "" : props.merchantName} className="h-9 max-w-36 object-contain" />
          ) : (
            <div aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg text-base font-bold" style={{ backgroundColor: `${colors.text}26` }}>
              {props.merchantName.slice(0, 1).toUpperCase()}
            </div>
          )}
          {showName && <p className="truncate text-base font-semibold">{props.merchantName}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[10px] font-semibold tracking-wide" style={{ color: colors.label }}>
            {texts.header.label}
          </p>
          <p className="text-xl leading-tight font-semibold tabular-nums">{texts.header.value}</p>
        </div>
      </div>

      <CardStrip design={design} state={state} logoUrl={props.logoUrl} bannerUrl={props.bannerUrl} />

      {texts.fields.length > 0 && (
        <div className="grid grid-cols-2 gap-3 px-4 pt-3 pb-4">
          {texts.fields.map((field, i) => (
            <div key={field.key} className={`min-w-0 ${i === 1 ? "text-right" : ""}`}>
              <p className="truncate text-[10px] font-semibold tracking-wide" style={{ color: colors.label }}>
                {field.label}
              </p>
              <p className="truncate text-base font-medium">{field.value}</p>
            </div>
          ))}
        </div>
      )}

      {props.qrCode && <QrCode value={props.qrCode} />}
    </div>
  );
}

// Bandeau de la carte : fond (couleur, dégradé ou photo, avec son voile) et tampons. Le même
// dessin sert la carte web, les aperçus Apple et Google du tableau de bord et les miniatures des
// modèles. Les tampons gagnés depuis l'affichage précédent « s'impriment » un à un.
export function CardStrip({
  design,
  state,
  logoUrl,
  bannerUrl,
  className = "aspect-[375/123]",
}: {
  design: CardDesign;
  state: CardState;
  logoUrl: string | null;
  bannerUrl: string | null; // photo envoyée par le commerce, déjà résolue (bibliothèque : chemin public)
  className?: string;
}) {
  const t = useT("common");
  const background = bannerBackground(design, () => bannerUrl ?? "");
  const image = background.image || null;
  const tree = stripTree(design, state, { art: stampArtPath, logo: logoUrl });
  const [shown, setShown] = useState({ balance: state.balance, from: state.balance });
  if (shown.balance !== state.balance) setShown({ balance: state.balance, from: shown.balance });
  const fresh = usesStampGrid(state) && state.balance > shown.from ? { from: Math.max(0, shown.from), to: Math.min(state.balance, state.goal) } : undefined;
  return (
    <div
      className={`relative w-full overflow-hidden ${className}`}
      style={{
        backgroundColor: background.color,
        backgroundImage: background.gradient ? gradientCss(background.gradient) : undefined,
      }}
    >
      {background.pattern && (
        <SvgTree node={patternTree(background.pattern.id, background.pattern.color, background.pattern.strength)} className="absolute inset-0 size-full" />
      )}
      {image && (
        // Photo de la bibliothèque ou du commerce, servie par FidéliPass : pas d'optimisation Next.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
      )}
      {background.dim > 0 && image && <div aria-hidden className="absolute inset-0" style={{ backgroundColor: `rgb(0 0 0 / ${background.dim})` }} />}
      <SvgTree
        node={tree}
        fresh={fresh}
        className="absolute inset-0 size-full"
        label={t("card.progress", {
          balance: state.balance,
          unit: t(state.type === "stamps" ? "card.units.stamps" : "card.units.points", { count: state.balance }),
          goal: state.goal,
        })}
      />
    </div>
  );
}

// QR code généré localement (SVG). Par défaut celui de la carte, à présenter au comptoir ;
// `label` le décrit autrement (affiche d'inscription), sans la mention « au comptoir ».
export function QrCode({ value, label }: { value: string; label?: string }) {
  const t = useT("common");
  const svg = renderSVG(value, { ecc: "M", border: 2, pixelSize: 8, whiteColor: "#ffffff", blackColor: "#000000" });
  if (label) {
    return (
      <div
        role="img"
        aria-label={label}
        className="w-full rounded-2xl bg-white p-3 [&>svg]:h-auto [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }
  return (
    <div className="flex flex-col items-center gap-2 px-4 pt-1 pb-5">
      <div
        role="img"
        aria-label={t("card.qrLabel")}
        className="w-48 max-w-full rounded-2xl bg-white p-3 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.35)] [&>svg]:h-auto [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="text-xs font-medium opacity-80">{t("card.showAtCounter")}</p>
    </div>
  );
}
