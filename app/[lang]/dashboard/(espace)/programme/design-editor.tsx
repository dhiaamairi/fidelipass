"use client";

// Éditeur du design de la carte : modèle de départ, couleurs et palettes, photo de fond, forme et
// icône des tampons, cases vides et case cadeau, bannière (couleur, dégradé, motif, photo de la
// bibliothèque ou du commerce), logo, textes, police et disposition. Il ne fait que modifier le
// brouillon : l'enregistrement est commun à la page.
import { useRef, useState, type ReactNode } from "react";
import { CardStrip } from "@/components/loyalty-card";
import { SegmentedControl } from "@/components/segmented-control";
import { SvgTree } from "@/components/svg-tree";
import { CARD_FONT_CLASS } from "@/components/card-fonts";
import { Alert, Button, Field, Input, Select, Slider, Switch, TextArea } from "@/components/ui";
import { mediaPath } from "@/lib/card-design/banner";
import { mix } from "@/lib/card-design/color";
import { FONT_IDS, type FontId } from "@/lib/card-design/fonts";
import { decorLabel, libraryLabel, paletteName, patternLabel, templateGroupLabel, templateName, templateSector } from "@/lib/card-design/labels";
import { BANNER_DECOR_IDS, BANNER_DECORS, BANNER_LIBRARY, BANNER_LIBRARY_IDS, bannerLibraryPath, type BannerDecorId, type BannerLibraryId } from "@/lib/card-design/library";
import { applyPalette, PALETTES } from "@/lib/card-design/palettes";
import { PATTERN_IDS, type PatternId } from "@/lib/card-design/patterns";
import { stripTree, type CardState } from "@/lib/card-design/render";
import {
  CARD_FINISHES,
  CARD_FRAMES,
  FIELD_KINDS,
  GRADIENT_STYLES,
  type BackdropDesign,
  type BannerDesign,
  type CardDesign,
  type CardLayout,
  type FieldKind,
} from "@/lib/card-design/schema";
import { STAMP_SHAPES } from "@/lib/card-design/shapes";
import { applyTemplate, CARD_TEMPLATES, TEMPLATE_GROUPS, type TemplateGroup } from "@/lib/card-design/templates";
import { fieldLabel } from "@/lib/card-design/texts";
import { useT } from "@/lib/i18n/client";
import { formatNumber } from "@/lib/i18n/format";
import { AssistantSection } from "./assistant";
import { assetsOf, backdropUrlOf, Chips, Group, logoUrlOf, TILE, tileState, type DesignEditorProps } from "./editor-parts";
import { BackdropUpload, BannerUpload, LogoUpload } from "./image-tools";
import { ColorField, EffectPicker, IconPicker, ShapePicker, StampSwatch } from "./pickers";

type Section = "assistant" | "templates" | "colors" | "backdrop" | "stamps" | "banner" | "logo" | "texts" | "font" | "layout";

export type { DesignEditorProps } from "./editor-parts";

export function DesignEditor(props: DesignEditorProps) {
  const t = useT("editor");
  const [section, setSection] = useState<Section>("assistant");
  const root = useRef<HTMLDivElement>(null);
  const stamps = props.type === "stamps";
  const sections: { value: Section; label: string }[] = [
    { value: "assistant", label: t("design.tabs.assistant") },
    { value: "templates", label: t("design.tabs.templates") },
    { value: "colors", label: t("design.tabs.colors") },
    { value: "backdrop", label: t("design.tabs.backdrop") },
    { value: "stamps", label: stamps ? t("design.tabs.stamps") : t("design.tabs.gauge") },
    { value: "banner", label: t("design.tabs.banner") },
    { value: "logo", label: t("design.tabs.logo") },
    { value: "texts", label: t("design.tabs.texts") },
    { value: "font", label: t("design.tabs.font") },
    { value: "layout", label: t("design.tabs.layout") },
  ];
  // Onglet choisi depuis le bas d'un long réglage : on remonte au début du nouveau.
  const open = (next: Section) => {
    setSection(next);
    const top = root.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) root.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <div ref={root} className="flex scroll-mt-4 flex-col gap-5">
      {/* Sur plusieurs lignes : tous les onglets restent visibles, même dans la colonne étroite de
          l'éditeur ; sur ordinateur, ils restent en haut de l'écran pendant qu'on fait défiler. */}
      <div
        role="tablist"
        aria-label={t("design.tablist")}
        className="z-20 -mx-2 flex flex-wrap gap-1.5 rounded-2xl px-2 py-2 md:sticky md:top-3 md:bg-surface/85 md:shadow-[var(--elevation-card)] md:backdrop-blur-xl"
      >
        {sections.map((s) => (
          <button
            key={s.value}
            type="button"
            role="tab"
            id={`design-tab-${s.value}`}
            aria-selected={section === s.value}
            aria-controls={`design-panel-${s.value}`}
            onClick={() => open(s.value)}
            className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
              section === s.value ? "bg-brand text-on-brand" : "bg-fill text-ink hover:bg-fill-strong"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`design-panel-${section}`} aria-labelledby={`design-tab-${section}`} key={section} className="animate-fade-up">
        {section === "assistant" && <AssistantSection {...props} />}
        {section === "templates" && <TemplatesSection {...props} />}
        {section === "colors" && <ColorsSection {...props} />}
        {section === "backdrop" && <BackdropSection {...props} />}
        {section === "stamps" && <StampsSection {...props} />}
        {section === "banner" && <BannerSection {...props} onOpenBackdrop={() => open("backdrop")} />}
        {section === "logo" && <LogoSection {...props} />}
        {section === "texts" && <TextsSection {...props} />}
        {section === "font" && <FontSection {...props} />}
        {section === "layout" && <LayoutSection {...props} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Modèles
// ---------------------------------------------------------------------
function TemplatesSection({ design, onChange, type, slug, readOnly }: DesignEditorProps) {
  const t = useT("editor");
  const [group, setGroup] = useState<TemplateGroup | "all">("all");
  const sample: CardState = type === "stamps" ? { type, balance: 3, goal: 8 } : { type, balance: 60, goal: 100 };
  const shown = CARD_TEMPLATES.filter((template) => group === "all" || template.group === group);
  const groups = [{ id: "all" as const, label: t("design.all") }, ...TEMPLATE_GROUPS.map((g) => ({ id: g.id, label: templateGroupLabel(g.id, t) }))];
  return (
    <Group title={t("design.templatesTitle", { count: CARD_TEMPLATES.length })} hint={t("design.templatesHint")}>
      <Chips label={t("design.families")} options={groups} value={group} onChange={setGroup} wrap />
      <div role="radiogroup" aria-label={t("design.cards")} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {shown.map((template) => {
          const selected = design.template === template.id;
          const preview = applyTemplate(design, template);
          return (
            <button
              key={template.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={readOnly}
              onClick={() => onChange(applyTemplate(design, template))}
              className={`flex flex-col gap-2 p-1.5 text-left ${TILE} rounded-2xl ${tileState(selected)}`}
            >
              <div className="overflow-hidden rounded-xl shadow-[var(--elevation-card)]" style={{ backgroundColor: template.design.colors.background }}>
                <CardStrip
                  design={preview}
                  state={sample}
                  logoUrl={logoUrlOf(preview, slug)}
                  bannerUrl={preview.banner.kind === "image" ? mediaPath(slug, preview.banner.mediaId) : null}
                  backdropUrl={backdropUrlOf(preview, slug)}
                />
              </div>
              <span className="px-1 pb-1">
                <span className="block text-sm font-semibold text-ink">{templateName(template, t)}</span>
                <span className="block truncate text-xs text-muted">{templateSector(template, t)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Group>
  );
}

// ---------------------------------------------------------------------
// Couleurs
// ---------------------------------------------------------------------
function ColorsSection({ design, onChange, readOnly }: DesignEditorProps) {
  const t = useT("editor");
  const setColor = (key: keyof CardDesign["colors"], value: string) => onChange({ ...design, colors: { ...design.colors, [key]: value } });
  return (
    <div className="flex flex-col gap-5">
      <Group title={t("design.palettes")} hint={t("design.palettesHint", { count: PALETTES.length })}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PALETTES.map((palette) => (
            <button
              key={palette.id}
              type="button"
              disabled={readOnly}
              onClick={() => onChange(applyPalette(design, palette))}
              className="flex h-12 items-center gap-2.5 rounded-xl bg-fill px-2.5 text-left text-sm font-medium text-ink transition-colors duration-150 hover:bg-fill-strong active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-black/10" style={{ backgroundColor: palette.colors.background }}>
                <span className="size-4 rounded-full" style={{ backgroundColor: palette.stamp.fill, boxShadow: `0 0 0 2px ${palette.colors.label}` }} />
              </span>
              <span className="line-clamp-2 leading-tight">{paletteName(palette.id, t)}</span>
            </button>
          ))}
        </div>
      </Group>
      <Group title={t("design.cardColors")} hint={t("design.cardColorsHint")}>
        <div className="grid gap-4 sm:grid-cols-3">
          <ColorField label={t("design.background")} value={design.colors.background} onChange={(v) => setColor("background", v)} disabled={readOnly} />
          <ColorField
            label={t("design.text")}
            value={design.colors.text}
            onChange={(v) => setColor("text", v)}
            disabled={readOnly}
            against={{ color: design.colors.background, name: t("design.theBackground") }}
          />
          <ColorField
            label={t("design.labels")}
            value={design.colors.label}
            onChange={(v) => setColor("label", v)}
            disabled={readOnly}
            against={{ color: design.colors.background, name: t("design.theBackground") }}
          />
        </div>
      </Group>
    </div>
  );
}

// ---------------------------------------------------------------------
// Tampons (ou jauge d'un programme à points)
// ---------------------------------------------------------------------
const WEIGHTS = ["thin", "regular", "bold"] as const;
const EMPTY_STYLES = ["outline", "dashed", "faded", "solid"] as const;

function StampsSection({ design, onChange, type, slug, readOnly }: DesignEditorProps) {
  const t = useT("editor");
  const weightOptions = WEIGHTS.map((value) => ({ value, label: t(`design.weights.${value}`) }));
  const emptyOptions = EMPTY_STYLES.map((value) => ({ value, label: t(`design.empty.${value}`) }));
  const stamps = type === "stamps";
  const assets = assetsOf(design, slug);
  const stamp = design.stamp;
  const setStamp = (changes: Partial<CardDesign["stamp"]>) => onChange({ ...design, stamp: { ...stamp, ...changes } });
  return (
    <div className="flex flex-col gap-5">
      <Group title={stamps ? t("design.shapeStamps") : t("design.shapeBadge")}>
        <ShapePicker design={design} assets={assets} onChange={(shape) => setStamp({ shape })} disabled={readOnly} />
        {STAMP_SHAPES[stamp.shape].silhouette && stamp.icon !== "none" && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-fill px-3 py-2 text-sm text-muted">
            <span>{t("design.silhouetteHint")}</span>
            <Button variant="ghost" className="h-9 px-3" disabled={readOnly} onClick={() => setStamp({ icon: "none" })}>
              {t("design.removeIcon")}
            </Button>
          </div>
        )}
      </Group>

      <Group title={stamps ? t("design.iconStamps") : t("design.iconBadge")} hint={t("design.iconHint")}>
        <IconPicker
          label={stamps ? t("design.iconStamps") : t("design.iconBadge")}
          value={stamp.icon}
          onChange={(icon) => setStamp({ icon: icon as CardDesign["stamp"]["icon"] })}
          disabled={readOnly}
          logo={{ url: assets.logo }}
          noneLabel={t("design.noIcon")}
          tint={{ background: stamp.fill, color: stamp.iconColor }}
          weight={stamp.iconWeight}
        />
        <SegmentedControl
          label={t("design.weight")}
          options={weightOptions}
          value={stamp.iconWeight}
          onChange={(iconWeight) => setStamp({ iconWeight })}
          className="w-full sm:w-72"
        />
      </Group>

      <Group title={stamps ? t("design.colorsStamp") : t("design.colorsGauge")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField label={stamps ? t("design.stamp") : t("design.gaugeFilled")} value={stamp.fill} onChange={(fill) => setStamp({ fill })} disabled={readOnly} />
          <ColorField
            label={t("design.icon")}
            value={stamp.iconColor}
            onChange={(iconColor) => setStamp({ iconColor })}
            disabled={readOnly}
            against={{ color: stamp.fill, name: t("design.theStamp") }}
          />
        </div>
        <Switch label={t("design.border")} checked={stamp.border !== null} onChange={(on) => setStamp({ border: on ? design.colors.background : null })} disabled={readOnly} />
        {stamp.border !== null && (
          <div className="sm:w-1/2">
            <ColorField label={t("design.borderColor")} value={stamp.border} onChange={(border) => setStamp({ border })} disabled={readOnly} />
          </div>
        )}
        {stamps && (
          <Switch
            label={t("design.tilt")}
            hint={t("design.tiltHint")}
            checked={stamp.tilt}
            onChange={(tilt) => setStamp({ tilt })}
            disabled={readOnly}
          />
        )}
      </Group>

      <Group title={t("design.effectTitle")} hint={t("design.effectHint")}>
        <EffectPicker design={design} assets={assets} onChange={(effect) => setStamp({ effect })} disabled={readOnly} />
      </Group>

      <Group title={stamps ? t("design.emptyStamps") : t("design.emptyGauge")}>
        <div className="flex flex-wrap items-center gap-4">
          <SegmentedControl label={t("design.emptyStyle")} options={emptyOptions} value={stamp.empty} onChange={(empty) => setStamp({ empty })} className="w-full sm:w-[30rem]" />
          <span className="flex items-center gap-2 rounded-xl p-2" style={{ backgroundColor: design.colors.background }}>
            <StampSwatch design={design} assets={assets} filled={false} className="size-10" label={t("design.emptySlot")} />
            <StampSwatch design={design} assets={assets} filled className="size-10" label={t("design.filledSlot")} />
          </span>
        </div>
        <div className="sm:w-1/2">
          <ColorField label={t("design.emptyColor")} value={stamp.emptyColor} onChange={(emptyColor) => setStamp({ emptyColor })} disabled={readOnly} />
        </div>
        {stamps && (
          <>
            <Switch
              label={t("design.numbers")}
              hint={t("design.numbersHint")}
              checked={stamp.numbers}
              onChange={(numbers) => setStamp({ numbers })}
              disabled={readOnly}
            />
            <Switch
              label={t("design.emptyIcon")}
              hint={stamp.numbers ? t("design.emptyIconHint") : undefined}
              checked={stamp.emptyIcon}
              onChange={(emptyIcon) => setStamp({ emptyIcon })}
              disabled={readOnly || stamp.numbers}
            />
          </>
        )}
      </Group>

      <Group title={stamps ? t("design.rewardStamps") : t("design.rewardGauge")} hint={t("design.rewardHint")}>
        <IconPicker
          label={t("design.rewardIcon")}
          value={stamp.rewardIcon}
          onChange={(rewardIcon) => setStamp({ rewardIcon: rewardIcon as CardDesign["stamp"]["rewardIcon"] })}
          disabled={readOnly}
          noneLabel={t("design.rewardNone")}
          tint={{ background: stamp.fill, color: stamp.iconColor }}
        />
      </Group>
    </div>
  );
}

// ---------------------------------------------------------------------
// Bannière
// ---------------------------------------------------------------------
type BannerKind = BannerDesign["kind"];
const BANNER_KINDS: BannerKind[] = ["color", "gradient", "pattern", "library", "image"];
const PHOTO_GROUPS = ["trade", "texture"] as const;

function BannerSection({ design, onChange, type, slug, readOnly, previewState, onOpenBackdrop }: DesignEditorProps & { onOpenBackdrop: () => void }) {
  const t = useT("editor");
  const decor = <DecorChoices design={design} onChange={onChange} type={type} slug={slug} readOnly={readOnly} previewState={previewState} goal={0} />;
  if (design.backdrop.kind !== "color") {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3">
          <Alert tone="info">{t("design.bannerWithBackdrop")}</Alert>
          <div>
            <Button variant="secondary" onClick={onOpenBackdrop}>
              {t("design.openBackdrop")}
            </Button>
          </div>
        </div>
        {decor}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <BannerChoices design={design} onChange={onChange} type={type} slug={slug} readOnly={readOnly} previewState={previewState} goal={0} />
      {decor}
    </div>
  );
}

const DECOR_GROUPS = ["photo", "illustration"] as const;
type DecorGroup = (typeof DECOR_GROUPS)[number];

// Décor détouré posé sur le bandeau (quel que soit son fond), et sa présence.
function DecorChoices({ design, onChange, type, slug, readOnly }: DesignEditorProps) {
  const t = useT("editor");
  const percent = (value: number) => formatNumber(t.locale, value, { style: "percent", maximumFractionDigits: 0 });
  const sample: CardState = type === "stamps" ? { type, balance: 2, goal: 6 } : { type, balance: 40, goal: 100 };
  const [group, setGroup] = useState<DecorGroup>(design.decor ? BANNER_DECORS[design.decor.id].group : "photo");
  // Présence gardée d'un décor à l'autre du même genre ; les photos de produits, entières.
  const opacityFor = (id: BannerDecorId) =>
    design.decor && BANNER_DECORS[design.decor.id].group === BANNER_DECORS[id].group ? design.decor.opacity : BANNER_DECORS[id].group === "photo" ? 1 : 0.85;
  const setDecor = (decor: CardDesign["decor"]) => onChange({ ...design, decor });
  const choices: (BannerDecorId | null)[] = [null, ...BANNER_DECOR_IDS.filter((id) => BANNER_DECORS[id].group === group)];
  const groups = DECOR_GROUPS.map((id) => ({ id, label: t(`design.decorGroups.${id}`) }));
  return (
    <Group title={t("design.decorTitle")} hint={t("design.decorHint")}>
      <Chips label={t("design.decorKind")} options={groups} value={group} onChange={setGroup} />
      <div role="radiogroup" aria-label={t("design.decors")} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {choices.map((id) => {
          const selected = (design.decor?.id ?? null) === id;
          const opacity = id ? opacityFor(id) : 1;
          return (
            <button
              key={id ?? "none"}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={readOnly}
              onClick={() => setDecor(id ? { id, opacity } : null)}
              className={`flex flex-col gap-1 p-1 text-left ${TILE} ${tileState(selected)}`}
            >
              <span className="block overflow-hidden rounded-lg">
                <CardStrip
                  design={{ ...design, decor: id ? { id, opacity } : null }}
                  state={sample}
                  logoUrl={null}
                  bannerUrl={design.banner.kind === "image" ? mediaPath(slug, design.banner.mediaId) : null}
                  backdropUrl={backdropUrlOf(design, slug)}
                />
              </span>
              <span className="truncate px-1 pb-0.5 text-xs font-medium text-ink">{id ? decorLabel(id, t) : t("design.noDecor")}</span>
            </button>
          );
        })}
      </div>
      {design.decor && (
        <Slider
          label={t("design.decorOpacity")}
          valueLabel={percent(design.decor.opacity)}
          min={0.15}
          max={1}
          step={0.05}
          value={design.decor.opacity}
          disabled={readOnly}
          onChange={(e) => design.decor && setDecor({ ...design.decor, opacity: Number(e.target.value) })}
        />
      )}
    </Group>
  );
}

function BannerChoices({ design, onChange, type, slug, readOnly, previewState }: DesignEditorProps) {
  const t = useT("editor");
  const bannerKinds = BANNER_KINDS.map((id) => ({ id, label: t(`design.bannerKinds.${id}`) }));
  const photoGroups = PHOTO_GROUPS.map((id) => ({ id, label: t(`design.photoGroups.${id}`) }));
  const percent = (value: number) => formatNumber(t.locale, value, { style: "percent", maximumFractionDigits: 0 });
  const banner = design.banner;
  // Réglages de chaque type gardés pendant l'édition : revenir au dégradé retrouve le sien.
  const memory = useRef<Partial<Record<BannerKind, BannerDesign>>>({ [banner.kind]: banner });
  // « Ma photo » choisi mais pas encore envoyée : le bouton d'envoi s'affiche, le design attend.
  const [photoMode, setPhotoMode] = useState(false);
  const [photoGroup, setPhotoGroup] = useState<"trade" | "texture">(banner.kind === "library" ? BANNER_LIBRARY[banner.id].group : "trade");
  const setBanner = (next: BannerDesign) => {
    memory.current[next.kind] = next;
    onChange({ ...design, banner: next });
  };
  const dim = banner.kind === "library" || banner.kind === "image" ? banner.dim : 0.3;
  const choose = (kind: BannerKind) => {
    setPhotoMode(kind === "image");
    const remembered = memory.current[kind];
    if (remembered) return setBanner(remembered);
    if (kind === "color") return setBanner({ kind, color: design.colors.background });
    if (kind === "gradient") return setBanner({ kind, from: design.colors.background, to: design.stamp.fill, angle: 135 });
    if (kind === "pattern") return setBanner({ kind, pattern: "dots", background: design.colors.background, color: design.stamp.fill, strength: 0.35 });
    if (kind === "library") return setBanner({ kind, id: "boutique", dim });
  };
  const kind: BannerKind = photoMode && banner.kind !== "image" ? "image" : banner.kind;
  const overlay = <SvgTree node={stripTree(design, previewState, assetsOf(design, slug))} className="absolute inset-0 size-full" />;
  const sample: CardState = type === "stamps" ? { type, balance: 2, goal: 6 } : { type, balance: 40, goal: 100 };

  return (
    <div className="flex flex-col gap-5">
      <Group title={t("design.bannerTitle")} hint={t("design.bannerHint")}>
        <Chips label={t("design.bannerKind")} options={bannerKinds} value={kind} onChange={choose} />
      </Group>

      {kind === "color" && banner.kind === "color" && (
        <div className="sm:w-1/2">
          <ColorField label={t("design.bannerColor")} value={banner.color} onChange={(color) => setBanner({ kind: "color", color })} disabled={readOnly} />
        </div>
      )}

      {kind === "gradient" && banner.kind === "gradient" && (
        <div className="flex flex-col gap-4">
          <Chips
            label={t("design.gradientStyle")}
            options={GRADIENT_STYLES.map((id) => ({ id, label: t(`design.gradientStyles.${id}`) }))}
            value={banner.style ?? "linear"}
            onChange={(style) => setBanner({ ...banner, style })}
          />
          <div className={`grid gap-4 ${banner.via ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            <ColorField label={banner.style === "radial" ? t("design.center") : t("design.from")} value={banner.from} onChange={(from) => setBanner({ ...banner, from })} disabled={readOnly} />
            {banner.via && <ColorField label={t("design.middle")} value={banner.via} onChange={(via) => setBanner({ ...banner, via })} disabled={readOnly} />}
            <ColorField label={banner.style === "radial" ? t("design.edges") : t("design.to")} value={banner.to} onChange={(to) => setBanner({ ...banner, to })} disabled={readOnly} />
          </div>
          <Switch
            label={t("design.threeColors")}
            hint={t("design.threeColorsHint")}
            checked={banner.via !== undefined}
            onChange={(on) => setBanner({ ...banner, via: on ? mix(banner.from, banner.to, 0.5) : undefined })}
            disabled={readOnly}
          />
          {banner.style !== "radial" && (
            <Slider
              label={t("design.angle")}
              valueLabel={`${banner.angle}°`}
              min={0}
              max={355}
              step={5}
              value={banner.angle}
              disabled={readOnly}
              onChange={(e) => setBanner({ ...banner, angle: Number(e.target.value) })}
            />
          )}
        </div>
      )}

      {kind === "pattern" && banner.kind === "pattern" && (
        <div className="flex flex-col gap-4">
          <div role="radiogroup" aria-label={t("design.patterns")} className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {PATTERN_IDS.map((pattern: PatternId) => (
              <button
                key={pattern}
                type="button"
                role="radio"
                aria-checked={banner.pattern === pattern}
                disabled={readOnly}
                onClick={() => setBanner({ ...banner, pattern })}
                className={`flex flex-col gap-1 p-1 text-left ${TILE} ${tileState(banner.pattern === pattern)}`}
              >
                <span className="block overflow-hidden rounded-lg">
                  <CardStrip design={{ ...design, banner: { ...banner, pattern } }} state={sample} logoUrl={null} bannerUrl={null} />
                </span>
                <span className="truncate px-1 pb-0.5 text-xs font-medium text-ink">{patternLabel(pattern, t)}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ColorField label={t("design.background")} value={banner.background} onChange={(background) => setBanner({ ...banner, background })} disabled={readOnly} />
            <ColorField label={t("design.patternColor")} value={banner.color} onChange={(color) => setBanner({ ...banner, color })} disabled={readOnly} />
          </div>
          <Slider
            label={t("design.strength")}
            valueLabel={percent(banner.strength)}
            min={0.1}
            max={1}
            step={0.05}
            value={banner.strength}
            disabled={readOnly}
            onChange={(e) => setBanner({ ...banner, strength: Number(e.target.value) })}
          />
        </div>
      )}

      {kind === "library" && banner.kind === "library" && (
        <Group title={t("design.libraryTitle")} hint={t("design.libraryHint")}>
          <Chips label={t("design.photoOrTexture")} options={photoGroups} value={photoGroup} onChange={setPhotoGroup} />
          <div role="radiogroup" aria-label={t("design.libraryTitle")} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BANNER_LIBRARY_IDS.filter((id) => BANNER_LIBRARY[id].group === photoGroup).map((id: BannerLibraryId) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={banner.id === id}
                disabled={readOnly}
                onClick={() => setBanner({ ...banner, id })}
                className={`flex flex-col gap-1 p-1 text-left ${TILE} ${tileState(banner.id === id)}`}
              >
                {/* Photo de la bibliothèque (fichier statique). */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={bannerLibraryPath(id)} alt="" loading="lazy" className="aspect-[375/123] w-full rounded-lg object-cover" />
                <span className="truncate px-1 pb-0.5 text-xs font-medium text-ink">{libraryLabel(id, t)}</span>
              </button>
            ))}
          </div>
        </Group>
      )}

      {kind === "image" && (
        <Group title={t("design.yourPhoto")} hint={t("design.yourPhotoHint")}>
          {banner.kind === "image" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaPath(slug, banner.mediaId)} alt={t("design.currentPhoto")} className="aspect-[1125/369] w-full rounded-xl object-cover sm:w-2/3" />
          )}
          <BannerUpload
            label={banner.kind === "image" ? t("design.changePhoto") : t("design.choosePhoto")}
            disabled={readOnly}
            dim={dim}
            overlay={overlay}
            onUploaded={(mediaId) => setBanner({ kind: "image", mediaId, dim })}
          />
        </Group>
      )}

      {(banner.kind === "library" || banner.kind === "image") && kind === banner.kind && (
        <Slider
          label={t("design.dim")}
          valueLabel={percent(banner.dim)}
          min={0}
          max={0.8}
          step={0.05}
          value={banner.dim}
          disabled={readOnly}
          onChange={(e) => setBanner({ ...banner, dim: Number(e.target.value) })}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Fond de la carte
// ---------------------------------------------------------------------
type BackdropKind = BackdropDesign["kind"];
const BACKDROP_KINDS: BackdropKind[] = ["color", "library", "image"];

function BackdropSection({ design, onChange, slug, readOnly }: DesignEditorProps) {
  const t = useT("editor");
  const backdropKinds = BACKDROP_KINDS.map((id) => ({ id, label: t(`design.backdropKinds.${id}`) }));
  const photoGroups = PHOTO_GROUPS.map((id) => ({ id, label: t(`design.photoGroups.${id}`) }));
  const percent = (value: number) => formatNumber(t.locale, value, { style: "percent", maximumFractionDigits: 0 });
  const backdrop = design.backdrop;
  const memory = useRef<Partial<Record<BackdropKind, BackdropDesign>>>({ [backdrop.kind]: backdrop });
  const [photoMode, setPhotoMode] = useState(false);
  const [photoGroup, setPhotoGroup] = useState<"trade" | "texture">(backdrop.kind === "library" ? BANNER_LIBRARY[backdrop.id].group : "trade");
  const setBackdrop = (next: BackdropDesign) => {
    memory.current[next.kind] = next;
    onChange({ ...design, backdrop: next });
  };
  const dim = backdrop.kind === "color" ? 0.35 : backdrop.dim;
  const choose = (kind: BackdropKind) => {
    setPhotoMode(kind === "image");
    const remembered = memory.current[kind];
    if (remembered) return setBackdrop(remembered);
    if (kind === "color") return setBackdrop({ kind });
    // Les photos de la bibliothèque sont au format du bandeau : floutées, elles restent belles en grand.
    if (kind === "library") return setBackdrop({ kind, id: design.banner.kind === "library" ? design.banner.id : "boutique", dim, blur: true });
  };
  const kind: BackdropKind = photoMode && backdrop.kind !== "image" ? "image" : backdrop.kind;

  return (
    <div className="flex flex-col gap-5">
      <Group title={t("design.backdropTitle")} hint={t("design.backdropHint")}>
        <Chips label={t("design.backdropKind")} options={backdropKinds} value={kind} onChange={choose} />
      </Group>

      {kind === "color" && <p className="text-sm text-muted">{t("design.backdropColorHint")}</p>}

      {kind === "library" && backdrop.kind === "library" && (
        <Group title={t("design.libraryTitle")} hint={t("design.libraryHint")}>
          <Chips label={t("design.photoOrTexture")} options={photoGroups} value={photoGroup} onChange={setPhotoGroup} />
          <div role="radiogroup" aria-label={t("design.backdropPhotos")} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BANNER_LIBRARY_IDS.filter((id) => BANNER_LIBRARY[id].group === photoGroup).map((id: BannerLibraryId) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={backdrop.id === id}
                disabled={readOnly}
                onClick={() => setBackdrop({ ...backdrop, id })}
                className={`flex flex-col gap-1 p-1 text-left ${TILE} ${tileState(backdrop.id === id)}`}
              >
                {/* Photo de la bibliothèque (fichier statique). */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={bannerLibraryPath(id)} alt="" loading="lazy" className="aspect-[375/123] w-full rounded-lg object-cover" />
                <span className="truncate px-1 pb-0.5 text-xs font-medium text-ink">{libraryLabel(id, t)}</span>
              </button>
            ))}
          </div>
        </Group>
      )}

      {kind === "image" && (
        <Group title={t("design.yourPhoto")} hint={t("design.yourBackdropHint")}>
          {backdrop.kind === "image" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaPath(slug, backdrop.mediaId)} alt={t("design.currentBackdrop")} className="aspect-[2/3] w-32 rounded-xl object-cover" />
          )}
          <BackdropUpload
            label={backdrop.kind === "image" ? t("design.changePhoto") : t("design.choosePhoto")}
            disabled={readOnly}
            dim={dim}
            onUploaded={(mediaId) => setBackdrop({ kind: "image", mediaId, dim, blur: false })}
          />
        </Group>
      )}

      {backdrop.kind !== "color" && kind === backdrop.kind && (
        <div className="flex flex-col gap-4">
          <Slider
            label={t("design.dim")}
            valueLabel={percent(backdrop.dim)}
            min={0}
            max={0.8}
            step={0.05}
            value={backdrop.dim}
            disabled={readOnly}
            onChange={(e) => setBackdrop({ ...backdrop, dim: Number(e.target.value) })}
          />
          <Switch
            label={t("design.blur")}
            hint={t("design.blurHint")}
            checked={backdrop.blur}
            onChange={(blur) => setBackdrop({ ...backdrop, blur })}
            disabled={readOnly}
          />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Police
// ---------------------------------------------------------------------
function FontSection({ design, onChange, readOnly }: DesignEditorProps) {
  const t = useT("editor");
  return (
    <Group title={t("design.fontTitle")} hint={t("design.fontHint")}>
      <div role="radiogroup" aria-label={t("design.fonts")} className="grid gap-2 sm:grid-cols-2">
        {FONT_IDS.map((id: FontId) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={design.font === id}
            disabled={readOnly}
            onClick={() => onChange({ ...design, font: id })}
            className={`flex flex-col gap-1 px-3 py-2.5 text-left ${TILE} ${tileState(design.font === id)}`}
          >
            <span className={`truncate text-xl leading-snug text-ink ${CARD_FONT_CLASS[id]}`}>{t(`fonts.${id}.label`)}</span>
            <span className="text-xs text-muted">{t(`fonts.${id}.hint`)}</span>
          </button>
        ))}
      </div>
    </Group>
  );
}

// ---------------------------------------------------------------------
// Disposition
// ---------------------------------------------------------------------
// Choix de la disposition ; libellés : editor.json, design.layoutOptions.
const ROWS = ["auto", "1", "2", "3"] as const;
const HEADERS = ["left", "center"] as const;
const SIZES = ["small", "medium", "large"] as const;
const CORNERS = ["square", "rounded", "round"] as const;
const ORDERS = ["stamps-first", "fields-first"] as const;

// Réglage à choix segmentés, avec son intitulé visible au-dessus.
function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span aria-hidden className="text-sm font-medium text-ink">
        {label}
      </span>
      {children}
    </div>
  );
}

function LayoutSection({ design, onChange, type, goal }: DesignEditorProps) {
  const t = useT("editor");
  const set = (changes: Partial<CardLayout>) => onChange({ ...design, layout: { ...design.layout, ...changes } });
  const { layout } = design;
  const rowOptions = ROWS.map((value) => ({ value, label: t(`design.layoutOptions.rows.${value}`) }));
  const headerOptions = HEADERS.map((value) => ({ value, label: t(`design.layoutOptions.header.${value}`) }));
  const sizeOptions = SIZES.map((value) => ({ value, label: t(`design.layoutOptions.size.${value}`) }));
  const cornerOptions = CORNERS.map((value) => ({ value, label: t(`design.layoutOptions.corners.${value}`) }));
  const orderOptions = ORDERS.map((value) => ({ value, label: t(`design.layoutOptions.order.${value}`) }));
  const frameOptions = CARD_FRAMES.map((value) => ({ value, label: t(`design.layoutOptions.frame.${value}`) }));
  const finishOptions = CARD_FINISHES.map((value) => ({ value, label: t(`design.layoutOptions.finish.${value}`) }));
  return (
    <div className="flex flex-col gap-5">
      {type === "stamps" && (
        <Group title={t("design.rowsTitle")} hint={t("design.rowsHint", { goal })}>
          <SegmentedControl label={t("design.rowsTitle")} options={rowOptions} value={layout.rows} onChange={(rows) => set({ rows })} className="w-full sm:w-[30rem]" />
        </Group>
      )}
      <Group title={t("design.webCard")} hint={t("design.webCardHint")}>
        <div className="flex flex-col gap-4">
          <Labeled label={t("design.headerAlign")}>
            <SegmentedControl label={t("design.headerAlign")} options={headerOptions} value={layout.header} onChange={(header) => set({ header })} className="w-full sm:w-72" />
          </Labeled>
          <Labeled label={t("design.logoSize")}>
            <SegmentedControl label={t("design.logoSize")} options={sizeOptions} value={layout.logoSize} onChange={(logoSize) => set({ logoSize })} className="w-full sm:w-80" />
          </Labeled>
          <Labeled label={t("design.qrSize")}>
            <SegmentedControl label={t("design.qrSize")} options={sizeOptions} value={layout.qrSize} onChange={(qrSize) => set({ qrSize })} className="w-full sm:w-80" />
          </Labeled>
          <Labeled label={t("design.corners")}>
            <SegmentedControl label={t("design.corners")} options={cornerOptions} value={layout.corners} onChange={(corners) => set({ corners })} className="w-full sm:w-96" />
          </Labeled>
          <Labeled label={t("design.blockOrder")}>
            <SegmentedControl label={t("design.blockOrder")} options={orderOptions} value={layout.order} onChange={(order) => set({ order })} className="w-full sm:w-[26rem]" />
          </Labeled>
          <Labeled label={t("design.frame")}>
            <SegmentedControl label={t("design.frame")} options={frameOptions} value={layout.frame} onChange={(frame) => set({ frame })} className="w-full sm:w-[26rem]" />
          </Labeled>
          <Labeled label={t("design.finish")}>
            <SegmentedControl label={t("design.finish")} options={finishOptions} value={layout.finish} onChange={(finish) => set({ finish })} className="w-full sm:w-96" />
          </Labeled>
        </div>
      </Group>
    </div>
  );
}

// ---------------------------------------------------------------------
// Logo
// ---------------------------------------------------------------------
function LogoSection({ design, onChange, slug, readOnly }: DesignEditorProps) {
  const t = useT("editor");
  const url = logoUrlOf(design, slug);
  const setLogo = (changes: Partial<CardDesign["logo"]>) => onChange({ ...design, logo: { ...design.logo, ...changes } });
  return (
    <div className="flex flex-col gap-5">
      <Group title={t("design.logoTitle")} hint={t("design.logoHint")}>
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-20 w-48 items-center justify-center rounded-xl px-4" style={{ backgroundColor: design.colors.background }}>
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={t("design.yourLogo")} className="max-h-14 max-w-full object-contain" />
            ) : (
              <span className="text-sm font-medium" style={{ color: design.colors.text }}>
                {t("design.noLogo")}
              </span>
            )}
          </span>
          <div className="flex flex-wrap gap-2">
            <LogoUpload label={url ? t("design.replaceLogo") : t("design.uploadLogo")} disabled={readOnly} onUploaded={(mediaId) => setLogo({ mediaId })} />
            {url && (
              <Button
                variant="ghost"
                disabled={readOnly}
                onClick={() =>
                  onChange({
                    ...design,
                    logo: { mediaId: null, showName: true },
                    // Plus de logo : les tampons qui l'affichaient reprennent une coche.
                    stamp: design.stamp.icon === "logo" ? { ...design.stamp, icon: "check" } : design.stamp,
                  })
                }
              >
                {t("design.remove")}
              </Button>
            )}
          </div>
        </div>
      </Group>
      <Switch
        label={t("design.showName")}
        hint={url ? t("design.showNameHint") : t("design.showNameNoLogo")}
        checked={design.logo.showName || !url}
        onChange={(showName) => setLogo({ showName })}
        disabled={readOnly || !url}
      />
    </div>
  );
}

// ---------------------------------------------------------------------
// Textes
// ---------------------------------------------------------------------
function TextsSection({ design, onChange, type, goal, readOnly }: DesignEditorProps) {
  const t = useT("editor");
  const common = useT("common");
  const stamps = type === "stamps";
  const fieldChoice = (kind: FieldKind) => (kind === "remaining" && !stamps ? t("design.fieldChoices.remainingPoints") : t(`design.fieldChoices.${kind}`));
  const setField = (index: 0 | 1 | 2 | 3, changes: Partial<CardDesign["fields"][number]>) => {
    const fields: CardDesign["fields"] = [{ ...design.fields[0] }, { ...design.fields[1] }, { ...design.fields[2] }, { ...design.fields[3] }];
    fields[index] = { ...fields[index], ...changes };
    onChange({ ...design, fields });
  };
  return (
    <div className="flex flex-col gap-5">
      <Field label={t("design.counter")} hint={t("design.counterHint", { label: common(stamps ? "card.stamps" : "card.points").toLocaleUpperCase(t.locale) })}>
        <Input
          value={design.balanceLabel}
          onChange={(e) => onChange({ ...design, balanceLabel: e.target.value })}
          placeholder={stamps ? t("design.counterPlaceholderStamps") : t("design.counterPlaceholderPoints")}
          maxLength={16}
          disabled={readOnly}
        />
      </Field>
      <p className="text-sm text-muted">{t("design.fieldsHint")}</p>
      {([0, 1, 2, 3] as const).map((index) => {
        const field = design.fields[index];
        return (
          <div key={index} className="grid gap-3 sm:grid-cols-2">
            <Field label={t(`design.fieldPlaces.${index}`)}>
              <Select value={field.kind} onChange={(e) => setField(index, { kind: e.target.value as FieldKind, label: "" })} disabled={readOnly}>
                {FIELD_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {fieldChoice(kind)}
                  </option>
                ))}
              </Select>
            </Field>
            {field.kind !== "none" && (
              <Field label={t("design.fieldLabel")} hint={t("design.fieldLabelHint", { label: fieldLabel(field.kind, common).toLocaleUpperCase(t.locale) })}>
                <Input value={field.label} onChange={(e) => setField(index, { label: e.target.value })} placeholder={fieldLabel(field.kind, common)} maxLength={24} disabled={readOnly} />
              </Field>
            )}
            {field.kind === "custom" && (
              <div className="sm:col-span-2">
                <Field label={t("design.customText")} hint={t("design.customHint")}>
                  <Input value={field.value} onChange={(e) => setField(index, { value: e.target.value })} placeholder={t("design.customPlaceholder")} maxLength={30} disabled={readOnly} />
                </Field>
              </div>
            )}
          </div>
        );
      })}
      <Field label={t("design.conditions")} hint={t("design.conditionsHint")}>
        <TextArea
          value={design.rulesText ?? ""}
          onChange={(e) => onChange({ ...design, rulesText: e.target.value === "" ? null : e.target.value })}
          placeholder={t("design.conditionsPlaceholder", { goal, unit: common(stamps ? "card.units.stamps" : "card.units.points", { count: goal }) })}
          maxLength={500}
          rows={3}
          disabled={readOnly}
        />
      </Field>
    </div>
  );
}
