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
import { CARD_FONTS, FONT_IDS, type FontId } from "@/lib/card-design/fonts";
import { BANNER_LIBRARY, BANNER_LIBRARY_IDS, bannerLibraryPath, type BannerLibraryId } from "@/lib/card-design/library";
import { applyPalette, PALETTES } from "@/lib/card-design/palettes";
import { PATTERN_IDS, PATTERNS, type PatternId } from "@/lib/card-design/patterns";
import { stripTree, type CardState } from "@/lib/card-design/render";
import { FIELD_KINDS, FIELD_LABELS, type BackdropDesign, type BannerDesign, type CardDesign, type CardLayout, type FieldKind } from "@/lib/card-design/schema";
import { applyTemplate, CARD_TEMPLATES, TEMPLATE_GROUPS, type TemplateGroup } from "@/lib/card-design/templates";
import { AssistantSection } from "./assistant";
import { assetsOf, backdropUrlOf, Chips, Group, logoUrlOf, TILE, tileState, type DesignEditorProps } from "./editor-parts";
import { BackdropUpload, BannerUpload, LogoUpload } from "./image-tools";
import { ColorField, IconPicker, ShapePicker, StampSwatch } from "./pickers";

type Section = "assistant" | "templates" | "colors" | "backdrop" | "stamps" | "banner" | "logo" | "texts" | "font" | "layout";

export type { DesignEditorProps } from "./editor-parts";

const FIELD_CHOICES: Record<FieldKind, string> = {
  firstName: "Prénom du client",
  reward: "Récompense",
  remaining: "Tampons restants avant la récompense",
  rewardsAvailable: "Récompenses disponibles",
  custom: "Texte libre (offre, horaires, réseau social…)",
  none: "Rien",
};

export function DesignEditor(props: DesignEditorProps) {
  const [section, setSection] = useState<Section>("assistant");
  const root = useRef<HTMLDivElement>(null);
  const stamps = props.type === "stamps";
  const sections: { value: Section; label: string }[] = [
    { value: "assistant", label: "Assistant" },
    { value: "templates", label: "Modèles" },
    { value: "colors", label: "Couleurs" },
    { value: "backdrop", label: "Fond" },
    { value: "stamps", label: stamps ? "Tampons" : "Jauge" },
    { value: "banner", label: "Bannière" },
    { value: "logo", label: "Logo" },
    { value: "texts", label: "Textes" },
    { value: "font", label: "Police" },
    { value: "layout", label: "Disposition" },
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
        aria-label="Réglages de la carte"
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
  const [group, setGroup] = useState<TemplateGroup | "all">("all");
  const sample: CardState = type === "stamps" ? { type, balance: 3, goal: 8 } : { type, balance: 60, goal: 100 };
  const shown = CARD_TEMPLATES.filter((t) => group === "all" || t.group === group);
  return (
    <Group
      title={`Partir d'un modèle (${CARD_TEMPLATES.length})`}
      hint="Couleurs, tampons et bannière d'un coup ; votre logo, votre photo et vos textes sont gardés. Tout reste modifiable ensuite."
    >
      <Chips label="Familles de modèles" options={[{ id: "all" as const, label: "Tous" }, ...TEMPLATE_GROUPS]} value={group} onChange={setGroup} wrap />
      <div role="radiogroup" aria-label="Modèles de carte" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {shown.map((t) => {
          const selected = design.template === t.id;
          const preview = applyTemplate(design, t);
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={readOnly}
              onClick={() => onChange(applyTemplate(design, t))}
              className={`flex flex-col gap-2 p-1.5 text-left ${TILE} rounded-2xl ${tileState(selected)}`}
            >
              <div className="overflow-hidden rounded-xl shadow-[var(--elevation-card)]" style={{ backgroundColor: t.design.colors.background }}>
                <CardStrip
                  design={preview}
                  state={sample}
                  logoUrl={logoUrlOf(preview, slug)}
                  bannerUrl={preview.banner.kind === "image" ? mediaPath(slug, preview.banner.mediaId) : null}
                  backdropUrl={backdropUrlOf(preview, slug)}
                />
              </div>
              <span className="px-1 pb-1">
                <span className="block text-sm font-semibold text-ink">{t.name}</span>
                <span className="block truncate text-xs text-muted">{t.sector}</span>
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
  const setColor = (key: keyof CardDesign["colors"], value: string) => onChange({ ...design, colors: { ...design.colors, [key]: value } });
  return (
    <div className="flex flex-col gap-5">
      <Group title="Palettes" hint={`${PALETTES.length} harmonies prêtes et lisibles : carte, tampons et fond du bandeau (sauf photo).`}>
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
              <span className="line-clamp-2 leading-tight">{palette.name}</span>
            </button>
          ))}
        </div>
      </Group>
      <Group title="Couleurs de la carte" hint="Le fond, le texte et les petits libellés (au-dessus des valeurs).">
        <div className="grid gap-4 sm:grid-cols-3">
          <ColorField label="Fond" value={design.colors.background} onChange={(v) => setColor("background", v)} disabled={readOnly} />
          <ColorField label="Texte" value={design.colors.text} onChange={(v) => setColor("text", v)} disabled={readOnly} against={{ color: design.colors.background, name: "le fond" }} />
          <ColorField label="Libellés" value={design.colors.label} onChange={(v) => setColor("label", v)} disabled={readOnly} against={{ color: design.colors.background, name: "le fond" }} />
        </div>
      </Group>
    </div>
  );
}

// ---------------------------------------------------------------------
// Tampons (ou jauge d'un programme à points)
// ---------------------------------------------------------------------
const WEIGHT_OPTIONS = [
  { value: "thin" as const, label: "Trait fin" },
  { value: "regular" as const, label: "Normal" },
  { value: "bold" as const, label: "Épais" },
];

const EMPTY_OPTIONS = [
  { value: "outline" as const, label: "Contour" },
  { value: "dashed" as const, label: "Pointillés" },
  { value: "faded" as const, label: "Transparent" },
  { value: "solid" as const, label: "Plein" },
];

function StampsSection({ design, onChange, type, slug, readOnly }: DesignEditorProps) {
  const stamps = type === "stamps";
  const assets = assetsOf(design, slug);
  const stamp = design.stamp;
  const setStamp = (changes: Partial<CardDesign["stamp"]>) => onChange({ ...design, stamp: { ...stamp, ...changes } });
  return (
    <div className="flex flex-col gap-5">
      <Group title={stamps ? "Forme des tampons" : "Forme du badge de récompense"}>
        <ShapePicker design={design} assets={assets} onChange={(shape) => setStamp({ shape })} disabled={readOnly} />
      </Group>

      <Group title={stamps ? "Icône des tampons" : "Icône du badge"} hint="Plus de 200 icônes au trait par thème, 50 illustrations en couleur, ou votre logo.">
        <IconPicker
          label={stamps ? "Icône des tampons" : "Icône du badge"}
          value={stamp.icon}
          onChange={(icon) => setStamp({ icon: icon as CardDesign["stamp"]["icon"] })}
          disabled={readOnly}
          logo={{ url: assets.logo }}
          noneLabel="Sans icône (forme seule)"
          tint={{ background: stamp.fill, color: stamp.iconColor }}
          weight={stamp.iconWeight}
        />
        <SegmentedControl
          label="Épaisseur du trait des icônes"
          options={WEIGHT_OPTIONS}
          value={stamp.iconWeight}
          onChange={(iconWeight) => setStamp({ iconWeight })}
          className="w-full sm:w-72"
        />
      </Group>

      <Group title={stamps ? "Couleurs du tampon" : "Couleurs de la jauge"}>
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField label={stamps ? "Tampon" : "Jauge remplie"} value={stamp.fill} onChange={(fill) => setStamp({ fill })} disabled={readOnly} />
          <ColorField label="Icône" value={stamp.iconColor} onChange={(iconColor) => setStamp({ iconColor })} disabled={readOnly} against={{ color: stamp.fill, name: "le tampon" }} />
        </div>
        <Switch label="Bordure autour du tampon" checked={stamp.border !== null} onChange={(on) => setStamp({ border: on ? design.colors.background : null })} disabled={readOnly} />
        {stamp.border !== null && (
          <div className="sm:w-1/2">
            <ColorField label="Bordure" value={stamp.border} onChange={(border) => setStamp({ border })} disabled={readOnly} />
          </div>
        )}
        {stamps && (
          <Switch
            label="Tampons penchés"
            hint="Chaque tampon est légèrement incliné, comme donné à la main avec un tampon encreur."
            checked={stamp.tilt}
            onChange={(tilt) => setStamp({ tilt })}
            disabled={readOnly}
          />
        )}
      </Group>

      <Group title={stamps ? "Cases encore vides" : "Partie vide de la jauge"}>
        <div className="flex flex-wrap items-center gap-4">
          <SegmentedControl label="Style des cases vides" options={EMPTY_OPTIONS} value={stamp.empty} onChange={(empty) => setStamp({ empty })} className="w-full sm:w-[30rem]" />
          <span className="flex items-center gap-2 rounded-xl p-2" style={{ backgroundColor: design.colors.background }}>
            <StampSwatch design={design} assets={assets} filled={false} className="size-10" label="Case vide" />
            <StampSwatch design={design} assets={assets} filled className="size-10" label="Case remplie" />
          </span>
        </div>
        <div className="sm:w-1/2">
          <ColorField label="Couleur des cases vides" value={stamp.emptyColor} onChange={(emptyColor) => setStamp({ emptyColor })} disabled={readOnly} />
        </div>
        {stamps && (
          <>
            <Switch
              label="Numéroter les cases vides"
              hint="1, 2, 3… : le client voit d'un coup d'œil où il en est."
              checked={stamp.numbers}
              onChange={(numbers) => setStamp({ numbers })}
              disabled={readOnly}
            />
            <Switch
              label="Icône visible en transparence sur les cases vides"
              hint={stamp.numbers ? "Les numéros remplacent l'icône sur les cases vides." : undefined}
              checked={stamp.emptyIcon}
              onChange={(emptyIcon) => setStamp({ emptyIcon })}
              disabled={readOnly || stamp.numbers}
            />
          </>
        )}
      </Group>

      <Group title={stamps ? "Dernière case : la récompense" : "Récompense au bout de la jauge"} hint="Son icône reste visible, même vide : le client sait ce qui l'attend.">
        <IconPicker
          label="Icône de la récompense"
          value={stamp.rewardIcon}
          onChange={(rewardIcon) => setStamp({ rewardIcon: rewardIcon as CardDesign["stamp"]["rewardIcon"] })}
          disabled={readOnly}
          noneLabel="Comme les autres cases"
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
const BANNER_KINDS: { id: BannerKind; label: string }[] = [
  { id: "color", label: "Couleur" },
  { id: "gradient", label: "Dégradé" },
  { id: "pattern", label: "Motif" },
  { id: "library", label: "Photos" },
  { id: "image", label: "Ma photo" },
];
const PHOTO_GROUPS = [
  { id: "trade" as const, label: "Métiers" },
  { id: "texture" as const, label: "Textures" },
];

function BannerSection({ design, onChange, type, slug, readOnly, previewState, onOpenBackdrop }: DesignEditorProps & { onOpenBackdrop: () => void }) {
  if (design.backdrop.kind !== "color") {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="info">
          Votre carte a une photo de fond : sur la carte web, les tampons se posent directement dessus, et Apple et Google en font leur bandeau. Pour choisir
          une bannière, repassez le fond en couleur unie.
        </Alert>
        <div>
          <Button variant="secondary" onClick={onOpenBackdrop}>
            Ouvrir l&apos;onglet Fond
          </Button>
        </div>
      </div>
    );
  }
  return <BannerChoices design={design} onChange={onChange} type={type} slug={slug} readOnly={readOnly} previewState={previewState} goal={0} />;
}

function BannerChoices({ design, onChange, type, slug, readOnly, previewState }: DesignEditorProps) {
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
      <Group title="Fond du bandeau" hint="La zone des tampons, au milieu de la carte (bannière en bas de la carte Google).">
        <Chips label="Type de bannière" options={BANNER_KINDS} value={kind} onChange={choose} />
      </Group>

      {kind === "color" && banner.kind === "color" && (
        <div className="sm:w-1/2">
          <ColorField label="Couleur du bandeau" value={banner.color} onChange={(color) => setBanner({ kind: "color", color })} disabled={readOnly} />
        </div>
      )}

      {kind === "gradient" && banner.kind === "gradient" && (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <ColorField label="Première couleur" value={banner.from} onChange={(from) => setBanner({ ...banner, from })} disabled={readOnly} />
            <ColorField label="Seconde couleur" value={banner.to} onChange={(to) => setBanner({ ...banner, to })} disabled={readOnly} />
          </div>
          <Slider
            label="Direction du dégradé"
            valueLabel={`${banner.angle}°`}
            min={0}
            max={355}
            step={5}
            value={banner.angle}
            disabled={readOnly}
            onChange={(e) => setBanner({ ...banner, angle: Number(e.target.value) })}
          />
        </div>
      )}

      {kind === "pattern" && banner.kind === "pattern" && (
        <div className="flex flex-col gap-4">
          <div role="radiogroup" aria-label="Motifs" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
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
                <span className="truncate px-1 pb-0.5 text-xs font-medium text-ink">{PATTERNS[pattern].label}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ColorField label="Fond" value={banner.background} onChange={(background) => setBanner({ ...banner, background })} disabled={readOnly} />
            <ColorField label="Motif" value={banner.color} onChange={(color) => setBanner({ ...banner, color })} disabled={readOnly} />
          </div>
          <Slider
            label="Intensité du motif"
            valueLabel={`${Math.round(banner.strength * 100)} %`}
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
        <Group title="Photos de la bibliothèque" hint="Créées pour FidéliPass, libres d'utilisation sur vos cartes.">
          <Chips label="Photos ou textures" options={PHOTO_GROUPS} value={photoGroup} onChange={setPhotoGroup} />
          <div role="radiogroup" aria-label="Photos de la bibliothèque" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                <span className="truncate px-1 pb-0.5 text-xs font-medium text-ink">{BANNER_LIBRARY[id].label}</span>
              </button>
            ))}
          </div>
        </Group>
      )}

      {kind === "image" && (
        <Group title="Votre photo" hint="Une photo de votre vitrine, de vos produits ou de votre équipe. Vous la cadrez ensuite au format du bandeau (3 : 1).">
          {banner.kind === "image" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaPath(slug, banner.mediaId)} alt="Votre photo actuelle" className="aspect-[1125/369] w-full rounded-xl object-cover sm:w-2/3" />
          )}
          <BannerUpload
            label={banner.kind === "image" ? "Changer de photo" : "Choisir une photo"}
            disabled={readOnly}
            dim={dim}
            overlay={overlay}
            onUploaded={(mediaId) => setBanner({ kind: "image", mediaId, dim })}
          />
        </Group>
      )}

      {(banner.kind === "library" || banner.kind === "image") && kind === banner.kind && (
        <Slider
          label="Assombrir la photo"
          valueLabel={`${Math.round(banner.dim * 100)} %`}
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
const BACKDROP_KINDS: { id: BackdropKind; label: string }[] = [
  { id: "color", label: "Couleur unie" },
  { id: "library", label: "Photos" },
  { id: "image", label: "Ma photo" },
];

function BackdropSection({ design, onChange, slug, readOnly }: DesignEditorProps) {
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
      <Group
        title="Fond de la carte"
        hint="Une couleur, ou une photo sur toute la carte web : les tampons se posent dessus. Apple et Google n'affichent pas de photo de fond : elle devient le bandeau de leurs cartes."
      >
        <Chips label="Type de fond" options={BACKDROP_KINDS} value={kind} onChange={choose} />
      </Group>

      {kind === "color" && (
        <p className="text-sm text-muted">
          La couleur du fond se règle dans l&apos;onglet Couleurs ; la zone des tampons, dans l&apos;onglet Bannière.
        </p>
      )}

      {kind === "library" && backdrop.kind === "library" && (
        <Group title="Photos de la bibliothèque" hint="Créées pour FidéliPass, libres d'utilisation sur vos cartes.">
          <Chips label="Photos ou textures" options={PHOTO_GROUPS} value={photoGroup} onChange={setPhotoGroup} />
          <div role="radiogroup" aria-label="Photos de fond" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                <span className="truncate px-1 pb-0.5 text-xs font-medium text-ink">{BANNER_LIBRARY[id].label}</span>
              </button>
            ))}
          </div>
        </Group>
      )}

      {kind === "image" && (
        <Group title="Votre photo" hint="Votre vitrine, vos produits, votre équipe… Vous la cadrez ensuite en portrait, au format de la carte.">
          {backdrop.kind === "image" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaPath(slug, backdrop.mediaId)} alt="Votre photo de fond actuelle" className="aspect-[2/3] w-32 rounded-xl object-cover" />
          )}
          <BackdropUpload
            label={backdrop.kind === "image" ? "Changer de photo" : "Choisir une photo"}
            disabled={readOnly}
            dim={dim}
            onUploaded={(mediaId) => setBackdrop({ kind: "image", mediaId, dim, blur: false })}
          />
        </Group>
      )}

      {backdrop.kind !== "color" && kind === backdrop.kind && (
        <div className="flex flex-col gap-4">
          <Slider
            label="Assombrir la photo"
            valueLabel={`${Math.round(backdrop.dim * 100)} %`}
            min={0}
            max={0.8}
            step={0.05}
            value={backdrop.dim}
            disabled={readOnly}
            onChange={(e) => setBackdrop({ ...backdrop, dim: Number(e.target.value) })}
          />
          <Switch
            label="Flouter la photo"
            hint="Un flou doux met en valeur les tampons et le texte (carte web)."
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
  return (
    <Group
      title="Police d'écriture"
      hint="Pour le nom du commerce, le compteur et les champs de la carte web. Apple Wallet et Google Wallet gardent leur propre police."
    >
      <div role="radiogroup" aria-label="Polices" className="grid gap-2 sm:grid-cols-2">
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
            <span className={`truncate text-xl leading-snug text-ink ${CARD_FONT_CLASS[id]}`}>{CARD_FONTS[id].label}</span>
            <span className="text-xs text-muted">{CARD_FONTS[id].hint}</span>
          </button>
        ))}
      </div>
    </Group>
  );
}

// ---------------------------------------------------------------------
// Disposition
// ---------------------------------------------------------------------
const ROW_OPTIONS = [
  { value: "auto" as const, label: "Auto" },
  { value: "1" as const, label: "1 rangée" },
  { value: "2" as const, label: "2 rangées" },
  { value: "3" as const, label: "3 rangées" },
];
const HEADER_OPTIONS = [
  { value: "left" as const, label: "À gauche" },
  { value: "center" as const, label: "Centré" },
];
const SIZE_OPTIONS = [
  { value: "small" as const, label: "Petit" },
  { value: "medium" as const, label: "Moyen" },
  { value: "large" as const, label: "Grand" },
];
const CORNER_OPTIONS = [
  { value: "square" as const, label: "Droits" },
  { value: "rounded" as const, label: "Arrondis" },
  { value: "round" as const, label: "Très arrondis" },
];
const ORDER_OPTIONS = [
  { value: "stamps-first" as const, label: "Tampons, puis champs" },
  { value: "fields-first" as const, label: "Champs, puis tampons" },
];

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
  const set = (changes: Partial<CardLayout>) => onChange({ ...design, layout: { ...design.layout, ...changes } });
  const { layout } = design;
  return (
    <div className="flex flex-col gap-5">
      {type === "stamps" && (
        <Group title="Rangées de tampons" hint={`Vos ${goal} tampons sur une, deux ou trois rangées. « Auto » choisit les cases les plus grandes. Aussi sur Apple et Google.`}>
          <SegmentedControl label="Rangées de tampons" options={ROW_OPTIONS} value={layout.rows} onChange={(rows) => set({ rows })} className="w-full sm:w-[30rem]" />
        </Group>
      )}
      <Group title="Carte web" hint="Apple Wallet et Google Wallet imposent leur mise en page : ces réglages ne changent que la carte web.">
        <div className="flex flex-col gap-4">
          <Labeled label="Logo et nom">
            <SegmentedControl label="Logo et nom" options={HEADER_OPTIONS} value={layout.header} onChange={(header) => set({ header })} className="w-full sm:w-72" />
          </Labeled>
          <Labeled label="Taille du logo">
            <SegmentedControl label="Taille du logo" options={SIZE_OPTIONS} value={layout.logoSize} onChange={(logoSize) => set({ logoSize })} className="w-full sm:w-80" />
          </Labeled>
          <Labeled label="Taille du QR code">
            <SegmentedControl label="Taille du QR code" options={SIZE_OPTIONS} value={layout.qrSize} onChange={(qrSize) => set({ qrSize })} className="w-full sm:w-80" />
          </Labeled>
          <Labeled label="Coins de la carte">
            <SegmentedControl label="Coins de la carte" options={CORNER_OPTIONS} value={layout.corners} onChange={(corners) => set({ corners })} className="w-full sm:w-96" />
          </Labeled>
          <Labeled label="Ordre des blocs">
            <SegmentedControl label="Ordre des blocs" options={ORDER_OPTIONS} value={layout.order} onChange={(order) => set({ order })} className="w-full sm:w-[26rem]" />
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
  const url = logoUrlOf(design, slug);
  const setLogo = (changes: Partial<CardDesign["logo"]>) => onChange({ ...design, logo: { ...design.logo, ...changes } });
  return (
    <div className="flex flex-col gap-5">
      <Group title="Logo du commerce" hint="En haut de la carte (et dans le rond de la carte Google). PNG à fond transparent conseillé.">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-20 w-48 items-center justify-center rounded-xl px-4" style={{ backgroundColor: design.colors.background }}>
            {url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt="Votre logo" className="max-h-14 max-w-full object-contain" />
            ) : (
              <span className="text-sm font-medium" style={{ color: design.colors.text }}>
                Aucun logo
              </span>
            )}
          </span>
          <div className="flex flex-wrap gap-2">
            <LogoUpload label={url ? "Remplacer le logo" : "Envoyer un logo"} disabled={readOnly} onUploaded={(mediaId) => setLogo({ mediaId })} />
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
                Retirer
              </Button>
            )}
          </div>
        </div>
      </Group>
      <Switch
        label="Afficher le nom du commerce à côté du logo"
        hint={url ? "Désactivez-le si votre logo contient déjà le nom." : "Sans logo, le nom est toujours affiché."}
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
const FIELD_PLACES = ["Champ 1 (sous le bandeau, à gauche)", "Champ 2 (à droite)", "Champ 3 (deuxième ligne, à gauche)", "Champ 4 (deuxième ligne, à droite)"] as const;

function TextsSection({ design, onChange, type, goal, readOnly }: DesignEditorProps) {
  const stamps = type === "stamps";
  const setField = (index: 0 | 1 | 2 | 3, changes: Partial<CardDesign["fields"][number]>) => {
    const fields: CardDesign["fields"] = [{ ...design.fields[0] }, { ...design.fields[1] }, { ...design.fields[2] }, { ...design.fields[3] }];
    fields[index] = { ...fields[index], ...changes };
    onChange({ ...design, fields });
  };
  return (
    <div className="flex flex-col gap-5">
      <Field label="Libellé du compteur" hint={`En haut à droite de la carte. Vide : « ${stamps ? "TAMPONS" : "POINTS"} ».`}>
        <Input
          value={design.balanceLabel}
          onChange={(e) => onChange({ ...design, balanceLabel: e.target.value })}
          placeholder={stamps ? "Tampons, Coupes, Cafés…" : "Points"}
          maxLength={16}
          disabled={readOnly}
        />
      </Field>
      <p className="text-sm text-muted">
        Jusqu&apos;à quatre champs, sur deux lignes. Apple Wallet les affiche sur une seule ligne sous le bandeau ; Google, dans le détail de la carte.
      </p>
      {([0, 1, 2, 3] as const).map((index) => {
        const field = design.fields[index];
        return (
          <div key={index} className="grid gap-3 sm:grid-cols-2">
            <Field label={FIELD_PLACES[index]}>
              <Select value={field.kind} onChange={(e) => setField(index, { kind: e.target.value as FieldKind, label: "" })} disabled={readOnly}>
                {FIELD_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {kind === "remaining" && !stamps ? "Points restants avant la récompense" : FIELD_CHOICES[kind]}
                  </option>
                ))}
              </Select>
            </Field>
            {field.kind !== "none" && (
              <Field label="Son libellé" hint={`Vide : « ${FIELD_LABELS[field.kind].toUpperCase()} ».`}>
                <Input value={field.label} onChange={(e) => setField(index, { label: e.target.value })} placeholder={FIELD_LABELS[field.kind]} maxLength={24} disabled={readOnly} />
              </Field>
            )}
            {field.kind === "custom" && (
              <div className="sm:col-span-2">
                <Field label="Texte affiché" hint="30 caractères maximum, le même pour tous vos clients.">
                  <Input value={field.value} onChange={(e) => setField(index, { value: e.target.value })} placeholder="-10 % le mardi, @moncommerce…" maxLength={30} disabled={readOnly} />
                </Field>
              </div>
            )}
          </div>
        );
      })}
      <Field label="Conditions (au dos de la carte)" hint="Facultatif, 500 caractères maximum.">
        <TextArea
          value={design.rulesText ?? ""}
          onChange={(e) => onChange({ ...design, rulesText: e.target.value === "" ? null : e.target.value })}
          placeholder={`Votre récompense au bout de ${goal} ${stamps ? "tampons" : "points"}. Montrez votre carte au comptoir.`}
          maxLength={500}
          rows={3}
          disabled={readOnly}
        />
      </Field>
    </div>
  );
}
