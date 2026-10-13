"use client";

// Assistant de l'éditeur : le patron indique son domaine, sa spécialité et sa marque (couleur, que
// l'on peut reprendre de son logo, et style) ; on lui propose des thèmes pro calculés pour lui, les
// icônes simples de son métier et les modèles qui lui correspondent. Rien n'est enregistré avant
// « Enregistrer » ; le profil n'entre dans le design qu'au choix d'un thème, d'une icône ou d'un modèle.
import { useState } from "react";
import { CardStrip } from "@/components/loyalty-card";
import { SegmentedControl } from "@/components/segmented-control";
import { Alert, Button } from "@/components/ui";
import { mediaPath } from "@/lib/card-design/banner";
import { isArt, STAMP_ART, stampArtPath } from "@/lib/card-design/library";
import type { CardState } from "@/lib/card-design/render";
import { ICON_WEIGHTS, type CardDesign } from "@/lib/card-design/schema";
import { findSpecialty, SECTORS } from "@/lib/card-design/sectors";
import { applyTemplate, CARD_TEMPLATES } from "@/lib/card-design/templates";
import { applyTheme, BRAND_STYLE_LABELS, proThemes, type BrandStyle } from "@/lib/card-design/themes";
import { STAMP_ICONS } from "@/lib/card-design/icons";
import { dominantColor } from "@/lib/client/card-editor";
import { backdropUrlOf, Chips, Group, logoUrlOf, TILE, tileState, type DesignEditorProps } from "./editor-parts";
import { ColorField, IconGlyph } from "./pickers";

const WEIGHT_OPTIONS = [
  { value: ICON_WEIGHTS[0], label: "Fin" },
  { value: ICON_WEIGHTS[1], label: "Normal" },
  { value: ICON_WEIGHTS[2], label: "Épais" },
];

// Couleur dominante du logo (même origine : lisible dans un canvas).
async function logoColor(url: string): Promise<string | null> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 48;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, 48, 48);
  return dominantColor(context.getImageData(0, 0, 48, 48).data);
}

export function AssistantSection({ design, onChange, type, slug, readOnly }: DesignEditorProps) {
  const saved = design.profile;
  const initial = findSpecialty(saved?.specialty ?? null);
  const [sectorId, setSectorId] = useState<string | null>(saved?.sector ?? initial?.sector.id ?? null);
  const [specialtyId, setSpecialtyId] = useState<string | null>(initial?.specialty.id ?? null);
  const [color, setColor] = useState(saved?.color ?? initial?.specialty.color ?? design.colors.background);
  const [style, setStyle] = useState<BrandStyle | "all">(saved?.style ?? "all");
  const [logoMessage, setLogoMessage] = useState<string | null>(null);
  const [readingLogo, setReadingLogo] = useState(false);

  const sector = SECTORS.find((s) => s.id === sectorId) ?? null;
  const specialty = sector?.specialties.find((s) => s.id === specialtyId) ?? null;
  const profile: CardDesign["profile"] = { sector: sectorId, specialty: specialtyId, color, style: style === "all" ? null : style };
  const themes = proThemes({ specialty, color, style: style === "all" ? null : style });
  const templates = specialty ? CARD_TEMPLATES.filter((t) => specialty.templates.includes(t.id)) : [];
  const logoUrl = logoUrlOf(design, slug);
  const sample: CardState = type === "stamps" ? { type, balance: 3, goal: 8 } : { type, balance: 60, goal: 100 };

  function chooseSpecialty(id: string) {
    setSpecialtyId(id);
    const found = findSpecialty(id);
    // Couleur de marque pas encore choisie : celle, typique, du métier.
    if (found && !saved?.color && color === design.colors.background) setColor(found.specialty.color);
  }

  async function pickLogoColor() {
    if (!logoUrl) return;
    setReadingLogo(true);
    setLogoMessage(null);
    try {
      const found = await logoColor(logoUrl);
      if (found) setColor(found);
      else setLogoMessage("Pas de couleur nette dans votre logo : choisissez-la ci-dessous.");
    } catch {
      setLogoMessage("Logo illisible : choisissez la couleur ci-dessous.");
    } finally {
      setReadingLogo(false);
    }
  }

  const setStamp = (changes: Partial<CardDesign["stamp"]>) => onChange({ ...design, stamp: { ...design.stamp, ...changes }, profile });

  return (
    <div className="flex flex-col gap-5">
      <Group title="Votre activité" hint="On vous propose ensuite des thèmes, des icônes et des modèles faits pour votre métier.">
        <Chips
          label="Domaine"
          options={SECTORS.map((s) => ({ id: s.id, label: s.label }))}
          value={sectorId}
          onChange={(id) => {
            setSectorId(id);
            setSpecialtyId(null);
          }}
          wrap
        />
        {sector && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-ink">Votre spécialité</p>
            <Chips label="Spécialité" options={sector.specialties.map((s) => ({ id: s.id, label: s.label }))} value={specialtyId} onChange={chooseSpecialty} wrap />
          </div>
        )}
      </Group>

      <Group title="Votre marque" hint="La couleur de votre enseigne et le style que vous voulez donner à votre carte.">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <ColorField label="Couleur de la marque" value={color} onChange={setColor} disabled={readOnly} />
          {logoUrl && (
            <div>
              <Button variant="secondary" onClick={() => void pickLogoColor()} loading={readingLogo} disabled={readOnly}>
                Prendre la couleur de mon logo
              </Button>
            </div>
          )}
        </div>
        {logoMessage && <Alert tone="info">{logoMessage}</Alert>}
        <Chips
          label="Style"
          options={[{ id: "all" as const, label: "Tous les styles" }, ...(Object.keys(BRAND_STYLE_LABELS) as BrandStyle[]).map((id) => ({ id, label: BRAND_STYLE_LABELS[id] }))]}
          value={style}
          onChange={setStyle}
          wrap
        />
      </Group>

      <Group
        title={specialty ? `Thèmes pro pour « ${specialty.label} »` : "Thèmes pro pour votre marque"}
        hint="Calculés à partir de votre couleur : textes toujours lisibles. Votre logo, votre photo et vos textes sont gardés."
      >
        <div role="radiogroup" aria-label="Thèmes pro" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {themes.map((theme) => {
            const preview = applyTheme(design, theme, profile);
            const selected = design.template === theme.design.template;
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={readOnly}
                onClick={() => onChange(preview)}
                className={`flex flex-col gap-2 rounded-2xl p-1.5 text-left ${TILE} ${tileState(selected)}`}
              >
                <span className="block overflow-hidden rounded-xl shadow-[var(--elevation-card)]" style={{ backgroundColor: preview.colors.background, color: preview.colors.text }}>
                  <span className="flex items-center justify-between px-2.5 py-1.5 text-[10px] font-semibold">
                    <span className="truncate">{specialty?.label ?? "Votre commerce"}</span>
                    <span style={{ color: preview.colors.label }}>TAMPONS 3 / 8</span>
                  </span>
                  <CardStrip
                    design={preview}
                    state={sample}
                    logoUrl={logoUrlOf(preview, slug)}
                    bannerUrl={preview.banner.kind === "image" ? mediaPath(slug, preview.banner.mediaId) : null}
                    backdropUrl={backdropUrlOf(preview, slug)}
                  />
                </span>
                <span className="px-1 pb-1 text-sm font-semibold text-ink">{theme.name}</span>
              </button>
            );
          })}
        </div>
      </Group>

      {specialty && (
        <Group title="Icônes simples du métier" hint="Au trait, sobres et lisibles. Touchez-en une pour l'utiliser dans vos tampons.">
          <div role="radiogroup" aria-label="Icônes du métier" className="flex flex-wrap gap-2">
            {specialty.icons.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={design.stamp.icon === id}
                aria-label={STAMP_ICONS[id].label}
                title={STAMP_ICONS[id].label}
                disabled={readOnly}
                onClick={() => setStamp({ icon: id })}
                className={`flex size-14 items-center justify-center ${TILE} ${design.stamp.icon === id ? "ring-2 ring-brand ring-offset-2 ring-offset-surface" : ""}`}
                style={{ backgroundColor: design.stamp.fill, color: design.stamp.iconColor }}
              >
                <IconGlyph id={id} weight={design.stamp.iconWeight} className="size-7" />
              </button>
            ))}
            {specialty.art.map((art) => (
              <button
                key={art}
                type="button"
                role="radio"
                aria-checked={design.stamp.icon === art}
                aria-label={`Illustration : ${STAMP_ART[art.slice(4) as keyof typeof STAMP_ART].label}`}
                title={STAMP_ART[art.slice(4) as keyof typeof STAMP_ART].label}
                disabled={readOnly}
                onClick={() => setStamp({ icon: art })}
                className={`flex size-14 items-center justify-center bg-fill ${TILE} ${design.stamp.icon === art ? "ring-2 ring-brand ring-offset-2 ring-offset-surface" : ""}`}
              >
                {/* Illustration de la bibliothèque (fichier statique). */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {isArt(art) && <img src={stampArtPath(art.slice(4) as keyof typeof STAMP_ART, "color")} alt="" className="size-10 object-contain" />}
              </button>
            ))}
          </div>
          <SegmentedControl
            label="Épaisseur du trait des icônes"
            options={WEIGHT_OPTIONS}
            value={design.stamp.iconWeight}
            onChange={(iconWeight) => setStamp({ iconWeight })}
            className="w-full sm:w-72"
          />
        </Group>
      )}

      {templates.length > 0 && (
        <Group title="Modèles de votre métier" hint="Des cartes toutes prêtes, avec photo et illustrations.">
          <div role="radiogroup" aria-label="Modèles du métier" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {templates.map((t) => {
              const preview = { ...applyTemplate(design, t), profile };
              const selected = design.template === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={readOnly}
                  onClick={() => onChange(preview)}
                  className={`flex flex-col gap-2 rounded-2xl p-1.5 text-left ${TILE} ${tileState(selected)}`}
                >
                  <span className="block overflow-hidden rounded-xl shadow-[var(--elevation-card)]" style={{ backgroundColor: t.design.colors.background }}>
                    <CardStrip
                      design={preview}
                      state={sample}
                      logoUrl={logoUrlOf(preview, slug)}
                      bannerUrl={preview.banner.kind === "image" ? mediaPath(slug, preview.banner.mediaId) : null}
                    backdropUrl={backdropUrlOf(preview, slug)}
                    />
                  </span>
                  <span className="px-1 pb-1">
                    <span className="block text-sm font-semibold text-ink">{t.name}</span>
                    <span className="block truncate text-xs text-muted">{t.sector}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </Group>
      )}
    </div>
  );
}
