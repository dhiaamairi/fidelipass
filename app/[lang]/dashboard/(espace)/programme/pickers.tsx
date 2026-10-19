"use client";

// Contrôles de l'éditeur de carte : couleurs, formes de tampon, icônes au trait et tampons
// illustrés de la bibliothèque. Chaque choix se voit aussitôt dans l'aperçu.
import { useState } from "react";
import { SearchIcon } from "@/components/icons";
import { SegmentedControl } from "@/components/segmented-control";
import { SvgTree } from "@/components/svg-tree";
import { Input } from "@/components/ui";
import { ICON_CATEGORIES, STAMP_ICONS, type IconCategory, type StampIconId } from "@/lib/card-design/icons";
import { isArt, stampArtPath, type StampArtId, type StampArtValue } from "@/lib/card-design/library";
import { ICON_STROKE, stampNode, type RenderAssets } from "@/lib/card-design/render";
import { STAMP_EFFECTS, type CardDesign } from "@/lib/card-design/schema";
import { SHAPE_IDS, type ShapeId } from "@/lib/card-design/shapes";
import { artLabel, iconCategoryLabel, iconLabel, shapeLabel } from "@/lib/card-design/labels";
import { contrastRatio, searchArt, searchIcons } from "@/lib/client/card-editor";
import { useT } from "@/lib/i18n/client";
import { formatNumber } from "@/lib/i18n/format";

const HEX = /^#[0-9A-F]{6}$/;
const SELECTED = "ring-2 ring-brand ring-offset-2 ring-offset-surface";
const TILE = "rounded-xl transition-[box-shadow,background-color] duration-150 active:scale-[0.97] motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-40";

// ---------------------------------------------------------------------
// Couleurs
// ---------------------------------------------------------------------
export function ColorField({
  label,
  value,
  onChange,
  disabled,
  against,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  against?: { color: string; name: string }; // couleur de fond : prévient si le texte devient illisible
}) {
  const t = useT("editor");
  // Saisie libre de l'hexadécimal : appliquée dès qu'elle forme une couleur valide.
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setText(value);
  }
  const ratio = against ? contrastRatio(value, against.color) : null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <span className="flex h-12 items-center gap-2.5 rounded-xl border border-line bg-surface px-2.5 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15">
        <input
          type="color"
          aria-label={t("pickers.pickColor", { label })}
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          disabled={disabled}
          className="size-8 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0 disabled:cursor-not-allowed"
        />
        <input
          aria-label={t("pickers.colorCode", { label })}
          value={text}
          disabled={disabled}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => {
            const next = `#${e.target.value.replace(/[^0-9a-fA-F]/g, "").slice(0, 6)}`.toUpperCase();
            setText(next);
            if (HEX.test(next)) onChange(next);
          }}
          onBlur={() => setText(value)}
          className="w-full min-w-0 bg-transparent font-mono text-sm text-ink uppercase outline-none disabled:opacity-50"
        />
      </span>
      {ratio !== null && ratio < 3 && (
        <span className="text-sm text-warning" aria-live="polite">
          {t("pickers.lowContrast", { against: against?.name ?? "", ratio: formatNumber(t.locale, ratio, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Un tampon seul, dessiné comme sur la carte
// ---------------------------------------------------------------------
export function StampSwatch({
  design,
  assets,
  filled = true,
  reward = false,
  className = "size-12",
  label,
}: {
  design: CardDesign;
  assets: RenderAssets;
  filled?: boolean;
  reward?: boolean;
  className?: string;
  label: string;
}) {
  const node = { tag: "svg", attrs: { viewBox: "-4 -4 108 108" }, children: [stampNode(design, { x: 0, y: 0, size: 100, filled, reward }, assets)] };
  return <SvgTree node={node} label={label} className={className} />;
}

export function ShapePicker({
  design,
  assets,
  onChange,
  disabled,
}: {
  design: CardDesign;
  assets: RenderAssets;
  onChange: (shape: ShapeId) => void;
  disabled: boolean;
}) {
  const t = useT("editor");
  return (
    <div role="radiogroup" aria-label={t("pickers.shapes")} className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
      {SHAPE_IDS.map((shape) => {
        const selected = design.stamp.shape === shape;
        return (
          <button
            key={shape}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(shape)}
            className={`flex flex-col items-center gap-1 p-2 ${TILE} ${selected ? `bg-brand-soft ${SELECTED}` : "bg-fill hover:bg-fill-strong"}`}
          >
            {/* Fond sombre : la forme se lit quelle que soit sa couleur. */}
            <span className="flex size-12 items-center justify-center rounded-lg" style={{ backgroundColor: design.colors.background }}>
              <StampSwatch design={{ ...design, stamp: { ...design.stamp, shape } }} assets={assets} className="size-10" label="" />
            </span>
            <span className="line-clamp-2 w-full text-center text-xs leading-tight font-medium text-ink">{shapeLabel(shape, t)}</span>
          </button>
        );
      })}
    </div>
  );
}

// Effet des cases remplies, chaque choix montré sur un tampon de la carte.
export function EffectPicker({
  design,
  assets,
  onChange,
  disabled,
}: {
  design: CardDesign;
  assets: RenderAssets;
  onChange: (effect: CardDesign["stamp"]["effect"]) => void;
  disabled: boolean;
}) {
  const t = useT("editor");
  return (
    <div role="radiogroup" aria-label={t("design.effectTitle")} className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {STAMP_EFFECTS.map((effect) => {
        const selected = design.stamp.effect === effect;
        return (
          <button
            key={effect}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(effect)}
            className={`flex flex-col items-center gap-1 p-2 ${TILE} ${selected ? `bg-brand-soft ${SELECTED}` : "bg-fill hover:bg-fill-strong"}`}
          >
            <span className="flex size-14 items-center justify-center rounded-lg" style={{ backgroundColor: design.colors.background }}>
              <StampSwatch design={{ ...design, stamp: { ...design.stamp, effect } }} assets={assets} className="size-11" label="" />
            </span>
            <span className="w-full truncate text-center text-xs font-medium text-ink">{t(`design.effects.${effect}`)}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------
// Icônes et illustrations
// ---------------------------------------------------------------------
export function IconGlyph({ id, className = "size-6", weight = "regular" }: { id: StampIconId; className?: string; weight?: CardDesign["stamp"]["iconWeight"] }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE[weight]} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      {STAMP_ICONS[id].nodes.map(([tag, attrs], i) => {
        const Tag = tag;
        return <Tag key={i} {...attrs} />;
      })}
    </svg>
  );
}

type IconValue = CardDesign["stamp"]["icon"] | CardDesign["stamp"]["rewardIcon"];
type Mode = "icons" | "art" | "other";

function modeOf(value: IconValue): Mode {
  if (isArt(value)) return "art";
  return value === "logo" || value === "none" ? "other" : "icons";
}

// Bibliothèque complète : icônes au trait (par thème, avec recherche), tampons illustrés en
// couleur, logo du commerce ou aucune icône. `logo` absent : pas de choix « Mon logo ».
export function IconPicker({
  label,
  value,
  onChange,
  disabled,
  logo,
  noneLabel,
  tint,
  weight = "regular",
}: {
  label: string;
  value: IconValue;
  onChange: (value: IconValue) => void;
  disabled: boolean;
  logo?: { url: string | null }; // url null : logo pas encore envoyé
  noneLabel: string;
  tint: { background: string; color: string }; // couleurs du tampon, pour juger le rendu
  weight?: CardDesign["stamp"]["iconWeight"];
}) {
  const t = useT("editor");
  const [mode, setMode] = useState<Mode>(() => modeOf(value));
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<IconCategory | "all">("all");
  const icons = searchIcons(query, category, t);
  const art = searchArt(query, t);
  const options = (["icons", "art", "other"] as const).map((id) => ({ value: id, label: t(id === "other" ? "pickers.modes.more" : `pickers.modes.${id}`) }));

  return (
    <div className="flex flex-col gap-3">
      <SegmentedControl label={t("pickers.library", { label })} options={options} value={mode} onChange={setMode} className="w-full sm:w-96" />
      {mode !== "other" && (
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={mode === "icons" ? t("pickers.searchIcons") : t("pickers.searchArt")}
            aria-label={t("pickers.search", { label })}
            className="pl-11"
          />
        </div>
      )}
      {mode === "icons" && (
        <>
          <div className="scroller-x -mx-1 flex gap-1.5 px-1 py-0.5" role="group" aria-label={t("pickers.themes")}>
            {[{ id: "all" as const, label: t("pickers.allIcons") }, ...ICON_CATEGORIES.map((c) => ({ id: c.id, label: iconCategoryLabel(c.id, t) }))].map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={category === c.id}
                onClick={() => setCategory(c.id)}
                className={`h-8 shrink-0 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
                  category === c.id ? "bg-brand text-on-brand" : "bg-fill text-ink hover:bg-fill-strong"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          {icons.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted">{t("pickers.noIcon", { query })}</p>
          ) : (
            <div role="radiogroup" aria-label={label} className="grid max-h-72 grid-cols-6 gap-1.5 overflow-y-auto p-1 sm:grid-cols-8 lg:grid-cols-10">
              {icons.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={value === id}
                  aria-label={iconLabel(id, t)}
                  title={iconLabel(id, t)}
                  disabled={disabled}
                  onClick={() => onChange(id)}
                  className={`flex aspect-square items-center justify-center ${TILE} ${value === id ? SELECTED : "hover:brightness-110"}`}
                  style={{ backgroundColor: tint.background, color: tint.color }}
                >
                  <IconGlyph id={id} weight={weight} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {mode === "art" &&
        (art.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">{t("pickers.noArt", { query })}</p>
        ) : (
          <div role="radiogroup" aria-label={label} className="grid max-h-[26rem] grid-cols-4 gap-2 overflow-y-auto p-1 sm:grid-cols-6 lg:grid-cols-7">
            {art.map((id: StampArtId) => {
              const artValue: StampArtValue = `art:${id}`;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={value === artValue}
                  disabled={disabled}
                  onClick={() => onChange(artValue)}
                  className={`flex flex-col items-center gap-1 bg-fill p-2 ${TILE} ${value === artValue ? `bg-brand-soft ${SELECTED}` : "hover:bg-fill-strong"}`}
                >
                  {/* Illustration de la bibliothèque (PNG statique) : pas d'optimisation Next. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={stampArtPath(id, "color")} alt="" className="size-12 object-contain" loading="lazy" />
                  <span className="w-full truncate text-center text-xs font-medium text-ink">{artLabel(id, t)}</span>
                </button>
              );
            })}
          </div>
        ))}
      {mode === "other" && (
        <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2">
          {logo && (
            <button
              type="button"
              role="radio"
              aria-checked={value === "logo"}
              disabled={disabled || !logo.url}
              onClick={() => onChange("logo")}
              className={`flex h-16 items-center gap-3 bg-fill px-3 text-left ${TILE} ${value === "logo" ? `bg-brand-soft ${SELECTED}` : "hover:bg-fill-strong"}`}
            >
              <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface">
                {logo.url ? (
                  // Logo du commerce servi par FidéliPass.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo.url} alt="" className="size-9 object-contain" />
                ) : (
                  <span className="text-xs text-muted">—</span>
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{t("pickers.myLogo")}</span>
                <span className="block text-xs text-muted">{logo.url ? t("pickers.myLogoHint") : t("pickers.uploadLogoFirst")}</span>
              </span>
            </button>
          )}
          <button
            type="button"
            role="radio"
            aria-checked={value === "none"}
            disabled={disabled}
            onClick={() => onChange("none")}
            className={`flex h-16 items-center bg-fill px-4 text-left text-sm font-semibold text-ink ${TILE} ${value === "none" ? `bg-brand-soft ${SELECTED}` : "hover:bg-fill-strong"}`}
          >
            {noneLabel}
          </button>
        </div>
      )}
    </div>
  );
}
