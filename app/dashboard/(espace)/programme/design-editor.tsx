"use client";

// Éditeur du design de la carte : modèle de départ, couleurs, forme et icône des tampons, cases
// vides et case cadeau, bannière (couleur, dégradé, photo de la bibliothèque ou du commerce), logo
// et textes. Il ne fait que modifier le brouillon : l'enregistrement est commun à la page.
import { useRef, useState, type ReactNode } from "react";
import { CardStrip } from "@/components/loyalty-card";
import { SegmentedControl } from "@/components/segmented-control";
import { SvgTree } from "@/components/svg-tree";
import { Button, Field, Input, Select, Slider, Switch, TextArea } from "@/components/ui";
import { mediaPath } from "@/lib/card-design/banner";
import { BANNER_LIBRARY, BANNER_LIBRARY_IDS, bannerLibraryPath, stampArtPath, type BannerLibraryId } from "@/lib/card-design/library";
import { stripTree, type CardState, type RenderAssets } from "@/lib/card-design/render";
import { FIELD_KINDS, FIELD_LABELS, type BannerDesign, type CardDesign, type FieldKind } from "@/lib/card-design/schema";
import { applyTemplate, CARD_TEMPLATES } from "@/lib/card-design/templates";
import { ColorField, IconPicker, ShapePicker, StampSwatch } from "./pickers";
import { BannerUpload, LogoUpload } from "./image-tools";

type Section = "templates" | "colors" | "stamps" | "banner" | "logo" | "texts";

export type DesignEditorProps = {
  design: CardDesign;
  onChange: (design: CardDesign) => void;
  type: "stamps" | "points";
  goal: number;
  slug: string;
  readOnly: boolean;
  previewState: CardState;
};

const FIELD_CHOICES: Record<FieldKind, string> = {
  firstName: "Prénom du client",
  reward: "Récompense",
  remaining: "Tampons restants avant la récompense",
  rewardsAvailable: "Récompenses disponibles",
  none: "Rien",
};

export function DesignEditor(props: DesignEditorProps) {
  const [section, setSection] = useState<Section>("templates");
  const stamps = props.type === "stamps";
  const sections: { value: Section; label: string }[] = [
    { value: "templates", label: "Modèles" },
    { value: "colors", label: "Couleurs" },
    { value: "stamps", label: stamps ? "Tampons" : "Jauge" },
    { value: "banner", label: "Bannière" },
    { value: "logo", label: "Logo" },
    { value: "texts", label: "Textes" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Réglages de la carte" className="scroller-x -mx-1 flex gap-1.5 px-1 py-0.5">
        {sections.map((s) => (
          <button
            key={s.value}
            type="button"
            role="tab"
            id={`design-tab-${s.value}`}
            aria-selected={section === s.value}
            aria-controls={`design-panel-${s.value}`}
            onClick={() => setSection(s.value)}
            className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
              section === s.value ? "bg-brand text-on-brand" : "bg-fill text-ink hover:bg-fill-strong"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`design-panel-${section}`} aria-labelledby={`design-tab-${section}`} key={section} className="animate-fade-up">
        {section === "templates" && <TemplatesSection {...props} />}
        {section === "colors" && <ColorsSection {...props} />}
        {section === "stamps" && <StampsSection {...props} />}
        {section === "banner" && <BannerSection {...props} />}
        {section === "logo" && <LogoSection {...props} />}
        {section === "texts" && <TextsSection {...props} />}
      </div>
    </div>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-5 first:border-t-0 first:pt-0">
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function logoUrlOf(design: CardDesign, slug: string): string | null {
  return design.logo.mediaId ? mediaPath(slug, design.logo.mediaId) : null;
}

function assetsOf(design: CardDesign, slug: string): RenderAssets {
  return { art: stampArtPath, logo: logoUrlOf(design, slug) };
}

// ---------------------------------------------------------------------
// Modèles
// ---------------------------------------------------------------------
function TemplatesSection({ design, onChange, type, slug, readOnly }: DesignEditorProps) {
  const sample: CardState = type === "stamps" ? { type, balance: 3, goal: 8 } : { type, balance: 60, goal: 100 };
  return (
    <Group title="Partir d'un modèle" hint="Couleurs, tampons et bannière d'un coup ; votre logo, votre photo et vos textes sont gardés. Tout reste modifiable ensuite.">
      <div role="radiogroup" aria-label="Modèles de carte" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {CARD_TEMPLATES.map((t) => {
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
              className={`flex flex-col gap-2 rounded-2xl p-1.5 text-left transition-[box-shadow,background-color] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:active:scale-100 ${
                selected ? "bg-brand-soft ring-2 ring-brand" : "hover:bg-fill"
              }`}
            >
              <div className="overflow-hidden rounded-xl shadow-[var(--elevation-card)]" style={{ backgroundColor: t.design.colors.background }}>
                <CardStrip
                  design={preview}
                  state={sample}
                  logoUrl={logoUrlOf(preview, slug)}
                  bannerUrl={preview.banner.kind === "image" ? mediaPath(slug, preview.banner.mediaId) : null}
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
      <Group title="Couleurs de la carte" hint="Le fond, le texte et les petits libellés (au-dessus des valeurs).">
        <div className="grid gap-4 sm:grid-cols-3">
          <ColorField label="Fond" value={design.colors.background} onChange={(v) => setColor("background", v)} disabled={readOnly} />
          <ColorField label="Texte" value={design.colors.text} onChange={(v) => setColor("text", v)} disabled={readOnly} against={{ color: design.colors.background, name: "le fond" }} />
          <ColorField label="Libellés" value={design.colors.label} onChange={(v) => setColor("label", v)} disabled={readOnly} against={{ color: design.colors.background, name: "le fond" }} />
        </div>
      </Group>
      <Group title="Palettes" hint="Les trois couleurs d'un modèle, sans toucher au reste.">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CARD_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={readOnly}
              onClick={() => onChange({ ...design, colors: t.design.colors })}
              className="flex h-11 items-center gap-2 rounded-xl bg-fill px-2.5 text-left text-sm font-medium text-ink transition-colors duration-150 hover:bg-fill-strong active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span aria-hidden className="flex shrink-0 -space-x-1.5">
                {[t.design.colors.background, t.design.colors.text, t.design.colors.label].map((color, i) => (
                  <span key={i} className="size-5 rounded-full ring-2 ring-surface" style={{ backgroundColor: color }} />
                ))}
              </span>
              <span className="truncate">{t.name}</span>
            </button>
          ))}
        </div>
      </Group>
    </div>
  );
}

// ---------------------------------------------------------------------
// Tampons (ou jauge d'un programme à points)
// ---------------------------------------------------------------------
function StampsSection({ design, onChange, type, slug, readOnly }: DesignEditorProps) {
  const stamps = type === "stamps";
  const assets = assetsOf(design, slug);
  const stamp = design.stamp;
  const setStamp = (changes: Partial<CardDesign["stamp"]>) => onChange({ ...design, stamp: { ...stamp, ...changes } });
  const EMPTY_OPTIONS = [
    { value: "outline" as const, label: "Contour" },
    { value: "faded" as const, label: "Transparent" },
    { value: "solid" as const, label: "Plein" },
  ];
  return (
    <div className="flex flex-col gap-5">
      <Group title={stamps ? "Forme des tampons" : "Forme du badge de récompense"}>
        <ShapePicker design={design} assets={assets} onChange={(shape) => setStamp({ shape })} disabled={readOnly} />
      </Group>

      <Group
        title={stamps ? "Icône des tampons" : "Icône du badge"}
        hint="Près d'une centaine d'icônes au trait, des illustrations en couleur, ou votre logo."
      >
        <IconPicker
          label={stamps ? "Icône des tampons" : "Icône du badge"}
          value={stamp.icon}
          onChange={(icon) => setStamp({ icon: icon as CardDesign["stamp"]["icon"] })}
          disabled={readOnly}
          logo={{ url: assets.logo }}
          noneLabel="Sans icône (forme seule)"
          tint={{ background: stamp.fill, color: stamp.iconColor }}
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
      </Group>

      <Group title={stamps ? "Cases encore vides" : "Partie vide de la jauge"}>
        <div className="flex flex-wrap items-center gap-4">
          <SegmentedControl label="Style des cases vides" options={EMPTY_OPTIONS} value={stamp.empty} onChange={(empty) => setStamp({ empty })} className="w-full sm:w-80" />
          <span className="flex items-center gap-2 rounded-xl p-2" style={{ backgroundColor: design.colors.background }}>
            <StampSwatch design={design} assets={assets} filled={false} className="size-10" label="Case vide" />
            <StampSwatch design={design} assets={assets} filled className="size-10" label="Case remplie" />
          </span>
        </div>
        <div className="sm:w-1/2">
          <ColorField label="Couleur des cases vides" value={stamp.emptyColor} onChange={(emptyColor) => setStamp({ emptyColor })} disabled={readOnly} />
        </div>
        {stamps && <Switch label="Icône visible en transparence sur les cases vides" checked={stamp.emptyIcon} onChange={(emptyIcon) => setStamp({ emptyIcon })} disabled={readOnly} />}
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

function BannerSection({ design, onChange, slug, readOnly, previewState }: DesignEditorProps) {
  const banner = design.banner;
  // Réglages de chaque type gardés pendant l'édition : revenir au dégradé retrouve le sien.
  const memory = useRef<Partial<Record<BannerKind, BannerDesign>>>({ [banner.kind]: banner });
  // « Ma photo » choisi mais pas encore envoyée : le bouton d'envoi s'affiche, le design attend.
  const [photoMode, setPhotoMode] = useState(false);
  const setBanner = (next: BannerDesign) => {
    memory.current[next.kind] = next;
    onChange({ ...design, banner: next });
  };
  const dim = banner.kind === "library" || banner.kind === "image" ? banner.dim : 0.3;
  const choose = (kind: BannerKind) => {
    const remembered = memory.current[kind];
    if (remembered) return setBanner(remembered);
    if (kind === "color") return setBanner({ kind, color: design.colors.background });
    if (kind === "gradient") return setBanner({ kind, from: design.colors.background, to: design.stamp.fill });
    if (kind === "library") return setBanner({ kind, id: "boutique", dim });
  };
  const kind: BannerKind = photoMode && banner.kind !== "image" ? "image" : banner.kind;
  const KINDS = [
    { value: "color" as const, label: "Couleur" },
    { value: "gradient" as const, label: "Dégradé" },
    { value: "library" as const, label: "Photos" },
    { value: "image" as const, label: "Ma photo" },
  ];
  const overlay = (
    <SvgTree node={stripTree(design, previewState, assetsOf(design, slug))} label="" className="absolute inset-0 size-full" />
  );

  return (
    <div className="flex flex-col gap-5">
      <Group title="Fond du bandeau" hint="La zone des tampons, au milieu de la carte (bannière en bas de la carte Google).">
        <SegmentedControl
          label="Type de bannière"
          options={KINDS}
          value={kind}
          onChange={(next) => {
            setPhotoMode(next === "image");
            choose(next);
          }}
          className="w-full sm:w-[28rem]"
        />
      </Group>

      {kind === "color" && banner.kind === "color" && (
        <div className="sm:w-1/2">
          <ColorField label="Couleur du bandeau" value={banner.color} onChange={(color) => setBanner({ kind: "color", color })} disabled={readOnly} />
        </div>
      )}

      {kind === "gradient" && banner.kind === "gradient" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField label="Début (en haut à gauche)" value={banner.from} onChange={(from) => setBanner({ ...banner, from })} disabled={readOnly} />
          <ColorField label="Fin (en bas à droite)" value={banner.to} onChange={(to) => setBanner({ ...banner, to })} disabled={readOnly} />
        </div>
      )}

      {kind === "library" && banner.kind === "library" && (
        <Group title="Photos de la bibliothèque" hint="Créées pour FidéliPass, libres d'utilisation sur vos cartes.">
          <div role="radiogroup" aria-label="Photos de la bibliothèque" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BANNER_LIBRARY_IDS.map((id: BannerLibraryId) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={banner.id === id}
                disabled={readOnly}
                onClick={() => setBanner({ ...banner, id })}
                className={`flex flex-col gap-1 rounded-xl p-1 text-left transition-[box-shadow,background-color] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
                  banner.id === id ? "bg-brand-soft ring-2 ring-brand" : "hover:bg-fill"
                }`}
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
        <Group
          title="Votre photo"
          hint="Une photo de votre vitrine, de vos produits ou de votre équipe. Vous la cadrez ensuite au format du bandeau (3 : 1)."
        >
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
function TextsSection({ design, onChange, type, goal, readOnly }: DesignEditorProps) {
  const stamps = type === "stamps";
  const setField = (index: 0 | 1, changes: Partial<CardDesign["fields"][number]>) => {
    const fields: CardDesign["fields"] = [{ ...design.fields[0] }, { ...design.fields[1] }];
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
      {([0, 1] as const).map((index) => {
        const field = design.fields[index];
        return (
          <div key={index} className="grid gap-3 sm:grid-cols-2">
            <Field label={index === 0 ? "Champ de gauche (sous le bandeau)" : "Champ de droite"}>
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
