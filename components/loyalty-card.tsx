"use client";

// Carte de fidélité au format d'une carte Wallet, aux couleurs du commerce : logo et compteur en
// haut, bandeau (photo ou dégradé) avec les tampons, jusqu'à quatre champs, puis le QR code. Même
// dessin des tampons que les cartes Apple et Google (lib/card-design), pour l'inscription, la carte
// web et l'aperçu. La police, la photo de fond et la disposition (`design.layout`) ne valent que
// pour la carte web : Apple et Google imposent leur mise en page.
import { useState } from "react";
import { renderSVG } from "uqr";
import { backdropPhoto, gradientCss, stripDecor, walletStripBackground } from "@/lib/card-design/banner";
import { stampArtPath } from "@/lib/card-design/library";
import { patternTree } from "@/lib/card-design/patterns";
import { stripTree, usesStampGrid, type CardState } from "@/lib/card-design/render";
import type { CardDesign, CardLayout } from "@/lib/card-design/schema";
import { cardTexts } from "@/lib/card-design/texts";
import { CARD_FONT_CLASS } from "./card-fonts";
import { useT } from "@/lib/i18n/client";
import { SvgTree } from "./svg-tree";

type Props = {
  merchantName: string;
  design: CardDesign;
  logoUrl: string | null;
  bannerUrl: string | null; // photo de la bannière (bibliothèque ou commerce), déjà résolue
  backdropUrl?: string | null; // photo de fond envoyée par le commerce, déjà résolue
  state: CardState;
  rewardLabel: string;
  firstName?: string | null;
  qrCode?: string; // « fp:<jeton> » : seulement sur la carte du client
};

const CORNERS: Record<CardLayout["corners"], string> = { square: "rounded-[8px]", rounded: "rounded-[22px]", round: "rounded-[34px]" };
const LOGO: Record<CardLayout["logoSize"], { img: string; letter: string }> = {
  small: { img: "h-7 max-w-28", letter: "size-7 text-sm" },
  medium: { img: "h-9 max-w-36", letter: "size-9 text-base" },
  large: { img: "h-14 max-w-52", letter: "size-12 text-xl" },
};
const QR_WIDTH: Record<CardLayout["qrSize"], string> = { small: "w-36", medium: "w-48", large: "w-60" };
// Liseré intérieur, à 6 px du bord : ses coins suivent ceux de la carte.
const INNER_CORNERS: Record<CardLayout["corners"], string> = { square: "rounded-[3px]", rounded: "rounded-[16px]", round: "rounded-[28px]" };
// Grain de papier : bruit SVG dessiné par le navigateur, sans image à télécharger.
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

// Liseré (couleur des libellés) et finition de la carte web : décor par-dessus le fond, sans
// toucher au contenu.
function CardFinish({ layout, color }: { layout: CardLayout; color: string }) {
  return (
    <>
      {layout.finish === "gloss" && (
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-[5]" style={{ backgroundImage: "linear-gradient(135deg, rgb(255 255 255 / 0.3) 0%, rgb(255 255 255 / 0.08) 38%, rgb(255 255 255 / 0) 55%)" }} />
      )}
      {layout.finish === "grain" && <div aria-hidden className="pointer-events-none absolute inset-0 -z-[5] opacity-[0.16] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />}
      {(layout.frame === "thin" || layout.frame === "double") && (
        <div aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]" style={{ boxShadow: `inset 0 0 0 2px ${color}` }} />
      )}
      {(layout.frame === "double" || layout.frame === "dashed") && (
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-[6px] z-10 ${INNER_CORNERS[layout.corners]} ${layout.frame === "dashed" ? "border-2 border-dashed" : "border"}`}
          style={{ borderColor: color }}
        />
      )}
    </>
  );
}

export function LoyaltyCard(props: Props) {
  const { design, state } = props;
  const { colors, layout } = design;
  const t = useT("common");
  const texts = cardTexts(design, { ...state, rewardLabel: props.rewardLabel, firstName: props.firstName ?? null }, t);
  const showName = design.logo.showName || !props.logoUrl;
  const font = CARD_FONT_CLASS[design.font];
  const backdrop = backdropPhoto(design, () => props.backdropUrl ?? "");
  const centered = layout.header === "center";
  const logo = LOGO[layout.logoSize];

  const brand = (
    <div className={`flex min-w-0 items-center gap-2.5 ${centered ? "flex-col gap-1.5" : ""}`}>
      {props.logoUrl ? (
        // Logo du commerce servi par FidéliPass : pas d'optimisation Next nécessaire.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={props.logoUrl} alt={showName ? "" : props.merchantName} className={`${logo.img} object-contain`} />
      ) : (
        <div aria-hidden className={`flex shrink-0 items-center justify-center rounded-lg font-bold ${logo.letter}`} style={{ backgroundColor: `${colors.text}26` }}>
          {props.merchantName.slice(0, 1).toUpperCase()}
        </div>
      )}
      {showName && <p className={`max-w-full truncate text-base font-semibold ${font}`}>{props.merchantName}</p>}
    </div>
  );
  const counter = (
    <div className={centered ? "flex items-baseline justify-center gap-2" : "shrink-0 text-right"}>
      <p className="text-[10px] font-semibold tracking-wide" style={{ color: colors.label }}>
        {texts.header.label}
      </p>
      <p className={`text-xl leading-tight font-semibold tabular-nums ${font}`}>{texts.header.value}</p>
    </div>
  );
  const strip = <CardStrip design={design} state={state} logoUrl={props.logoUrl} bannerUrl={props.bannerUrl} transparent={backdrop !== null} />;
  const fields = texts.fields.length > 0 && (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 px-4 pt-3 pb-4">
      {texts.fields.map((field, i) => (
        <div key={field.key} className={`min-w-0 ${i % 2 === 1 ? "text-right" : ""}`}>
          <p className="truncate text-[10px] font-semibold tracking-wide" style={{ color: colors.label }}>
            {field.label}
          </p>
          <p className={`truncate text-base font-medium ${font}`}>{field.value}</p>
        </div>
      ))}
    </div>
  );

  return (
    <div
      className={`relative isolate overflow-hidden shadow-[var(--elevation-raised)] ${CORNERS[layout.corners]}`}
      style={{ backgroundColor: colors.background, color: colors.text }}
    >
      {backdrop && (
        <>
          {/* Photo de fond servie par FidéliPass (bibliothèque ou commerce) : pas d'optimisation Next. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={backdrop.image} alt="" className={`absolute inset-0 -z-10 size-full object-cover ${backdrop.blur ? "scale-110 blur-md" : ""}`} />
          {backdrop.dim > 0 && <div aria-hidden className="absolute inset-0 -z-10" style={{ backgroundColor: `rgb(0 0 0 / ${backdrop.dim})` }} />}
        </>
      )}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] ring-1 ring-black/5 ring-inset" />
      <CardFinish layout={layout} color={colors.label} />

      <div className={`flex gap-3 px-4 pt-4 pb-3 ${centered ? "flex-col items-center text-center" : "items-center justify-between"}`}>
        {brand}
        {counter}
      </div>

      {layout.order === "fields-first" ? (
        <>
          {fields}
          {strip}
          <div className="h-3" />
        </>
      ) : (
        <>
          {strip}
          {fields}
        </>
      )}

      {props.qrCode && <QrCode value={props.qrCode} width={QR_WIDTH[layout.qrSize]} />}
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
  backdropUrl = null,
  transparent = false,
  className = "aspect-[375/123]",
}: {
  design: CardDesign;
  state: CardState;
  logoUrl: string | null;
  bannerUrl: string | null; // photo envoyée par le commerce, déjà résolue (bibliothèque : chemin public)
  backdropUrl?: string | null; // photo de fond envoyée par le commerce, déjà résolue
  // Sans fond : la carte web dessine sa photo de fond derrière les tampons. Sinon, le bandeau des
  // cartes Apple et Google (la photo de fond y devient le bandeau).
  transparent?: boolean;
  className?: string;
}) {
  const t = useT("common");
  const photoUrl = (id: string) => (design.backdrop.kind === "image" && id === design.backdrop.mediaId ? backdropUrl : bannerUrl) ?? "";
  const background = transparent ? null : walletStripBackground(design, photoUrl);
  const image = background?.image || null;
  const decor = stripDecor(design); // posé aussi sur la photo de fond de la carte web
  const tree = stripTree(design, state, { art: stampArtPath, logo: logoUrl });
  const [shown, setShown] = useState({ balance: state.balance, from: state.balance });
  if (shown.balance !== state.balance) setShown({ balance: state.balance, from: shown.balance });
  const fresh = usesStampGrid(state) && state.balance > shown.from ? { from: Math.max(0, shown.from), to: Math.min(state.balance, state.goal) } : undefined;
  return (
    <div
      className={`relative w-full overflow-hidden ${className}`}
      style={
        background
          ? { backgroundColor: background.color, backgroundImage: background.gradient ? gradientCss(background.gradient) : undefined }
          : undefined
      }
    >
      {background?.pattern && (
        <SvgTree node={patternTree(background.pattern.id, background.pattern.color, background.pattern.strength)} className="absolute inset-0 size-full" />
      )}
      {image && (
        // Photo de la bibliothèque ou du commerce, servie par FidéliPass : pas d'optimisation Next.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
      )}
      {background && background.dim > 0 && image && <div aria-hidden className="absolute inset-0" style={{ backgroundColor: `rgb(0 0 0 / ${background.dim})` }} />}
      {decor && (
        // Décor détouré de la bibliothèque (PNG statique) : pas d'optimisation Next.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={decor.image} alt="" className="absolute inset-0 size-full object-cover" style={{ opacity: decor.opacity }} />
      )}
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
export function QrCode({ value, label, width = "w-48" }: { value: string; label?: string; width?: string }) {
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
        className={`${width} max-w-full rounded-2xl bg-white p-3 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.35)] [&>svg]:h-auto [&>svg]:w-full`}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="text-xs font-medium opacity-80">{t("card.showAtCounter")}</p>
    </div>
  );
}
