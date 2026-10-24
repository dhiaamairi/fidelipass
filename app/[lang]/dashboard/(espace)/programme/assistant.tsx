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
import { artLabel, brandStyleLabel, iconLabel, sectorLabel, specialtyLabel, templateName, templateSector, themeName } from "@/lib/card-design/labels";
import { dominantColor } from "@/lib/client/card-editor";
import { useT } from "@/lib/i18n/client";
import { backdropUrlOf, Chips, Group, logoUrlOf, TILE, tileState, type DesignEditorProps } from "./editor-parts";
import { ColorField, IconGlyph } from "./pickers";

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
  const t = useT("editor");
  const common = useT("common");
  const weightOptions = ICON_WEIGHTS.map((value) => ({ value, label: t(`assistant.weights.${value}`) }));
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
  const templates = specialty ? CARD_TEMPLATES.filter((template) => specialty.templates.includes(template.id)) : [];
  const specialtyName = sector && specialty ? specialtyLabel(sector, specialty, t) : null;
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
      else setLogoMessage(t("assistant.noLogoColor"));
    } catch {
      setLogoMessage(t("assistant.logoUnreadable"));
    } finally {
      setReadingLogo(false);
    }
  }

  const setStamp = (changes: Partial<CardDesign["stamp"]>) => onChange({ ...design, stamp: { ...design.stamp, ...changes }, profile });

  return (
    <div className="flex flex-col gap-5">
      <Group title={t("assistant.activity")} hint={t("assistant.activityHint")}>
        <Chips
          label={t("assistant.domain")}
          options={SECTORS.map((s) => ({ id: s.id, label: sectorLabel(s, t) }))}
          value={sectorId}
          onChange={(id) => {
            setSectorId(id);
            setSpecialtyId(null);
          }}
          wrap
        />
        {sector && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-ink">{t("assistant.specialty")}</p>
            <Chips
              label={t("assistant.specialtyLabel")}
              options={sector.specialties.map((s) => ({ id: s.id, label: specialtyLabel(sector, s, t) }))}
              value={specialtyId}
              onChange={chooseSpecialty}
              wrap
            />
          </div>
        )}
      </Group>

      <Group title={t("assistant.brand")} hint={t("assistant.brandHint")}>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <ColorField label={t("assistant.brandColor")} value={color} onChange={setColor} disabled={readOnly} />
          {logoUrl && (
            <div>
              <Button variant="secondary" onClick={() => void pickLogoColor()} loading={readingLogo} disabled={readOnly}>
                {t("assistant.logoColor")}
              </Button>
            </div>
          )}
        </div>
        {logoMessage && <Alert tone="info">{logoMessage}</Alert>}
        <Chips
          label={t("assistant.style")}
          options={[{ id: "all" as const, label: t("assistant.allStyles") }, ...(Object.keys(BRAND_STYLE_LABELS) as BrandStyle[]).map((id) => ({ id, label: brandStyleLabel(id, t) }))]}
          value={style}
          onChange={setStyle}
          wrap
        />
      </Group>

      <Group
        title={specialtyName ? t("assistant.themesFor", { specialty: specialtyName }) : t("assistant.themesForBrand")}
        hint={t("assistant.themesHint")}
      >
        <div role="radiogroup" aria-label={t("assistant.themes")} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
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
                    <span className="truncate">{specialtyName ?? t("assistant.yourBusiness")}</span>
                    <span style={{ color: preview.colors.label }}>{common("card.stamps").toLocaleUpperCase(t.locale)} 3 / 8</span>
                  </span>
                  <CardStrip
                    design={preview}
                    state={sample}
                    logoUrl={logoUrlOf(preview, slug)}
                    bannerUrl={preview.banner.kind === "image" ? mediaPath(slug, preview.banner.mediaId) : null}
                    backdropUrl={backdropUrlOf(preview, slug)}
                  />
                </span>
                <span className="px-1 pb-1 text-sm font-semibold text-ink">{themeName(theme, t)}</span>
              </button>
            );
          })}
        </div>
      </Group>

      {specialty && (
        <Group title={t("assistant.tradeIcons")} hint={t("assistant.tradeIconsHint")}>
          <div role="radiogroup" aria-label={t("assistant.tradeIconsLabel")} className="flex flex-wrap gap-2">
            {specialty.icons.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={design.stamp.icon === id}
                aria-label={iconLabel(id, t)}
                title={iconLabel(id, t)}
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
                aria-label={t("assistant.illustration", { label: artLabel(art.slice(4) as keyof typeof STAMP_ART, t) })}
                title={artLabel(art.slice(4) as keyof typeof STAMP_ART, t)}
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
            label={t("design.weight")}
            options={weightOptions}
            value={design.stamp.iconWeight}
            onChange={(iconWeight) => setStamp({ iconWeight })}
            className="w-full sm:w-72"
          />
        </Group>
      )}

      {templates.length > 0 && (
        <Group title={t("assistant.tradeTemplates")} hint={t("assistant.tradeTemplatesHint")}>
          <div role="radiogroup" aria-label={t("assistant.tradeTemplatesLabel")} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {templates.map((template) => {
              const preview = { ...applyTemplate(design, template), profile };
              const selected = design.template === template.id;
              return (
                <button
                  key={template.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={readOnly}
                  onClick={() => onChange(preview)}
                  className={`flex flex-col gap-2 rounded-2xl p-1.5 text-left ${TILE} ${tileState(selected)}`}
                >
                  <span className="block overflow-hidden rounded-xl shadow-[var(--elevation-card)]" style={{ backgroundColor: template.design.colors.background }}>
                    <CardStrip
                      design={preview}
                      state={sample}
                      logoUrl={logoUrlOf(preview, slug)}
                      bannerUrl={preview.banner.kind === "image" ? mediaPath(slug, preview.banner.mediaId) : null}
                    backdropUrl={backdropUrlOf(preview, slug)}
                    />
                  </span>
                  <span className="px-1 pb-1">
                    <span className="block text-sm font-semibold text-ink">{templateName(template, t)}</span>
                    <span className="block truncate text-xs text-muted">{templateSector(template, t)}</span>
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
