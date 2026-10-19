// Libellés des données de l'éditeur de carte dans la langue du tableau de bord
// (messages/<langue>/editor.json → « data »). Les libellés français écrits dans les modules de
// lib/card-design restent la référence et servent de repli ; tests/unit/i18n.test.ts vérifie que
// le fichier français leur est identique.
import type { Translator } from "@/lib/i18n/translator";
import { ICON_CATEGORIES, STAMP_ICONS, type IconCategory, type StampIconId } from "./icons";
import { BANNER_DECORS, BANNER_LIBRARY, STAMP_ART, type BannerDecorId, type BannerLibraryId, type StampArtId } from "./library";
import { PALETTES } from "./palettes";
import { PATTERNS, type PatternId } from "./patterns";
import type { Sector, Specialty } from "./sectors";
import { STAMP_SHAPES, type ShapeId } from "./shapes";
import { TEMPLATE_GROUPS, type CardTemplate, type TemplateGroup } from "./templates";
import { BRAND_STYLE_LABELS, type BrandStyle, type ProTheme } from "./themes";

type T = Translator<"editor">;

export const iconLabel = (id: StampIconId, t: T) => t.dynamic(`data.icons.${id}.label`) ?? STAMP_ICONS[id].label;
export const iconKeywords = (id: StampIconId, t: T) => t.dynamic(`data.icons.${id}.keywords`) ?? STAMP_ICONS[id].keywords;
export const iconCategoryLabel = (id: IconCategory, t: T) =>
  t.dynamic(`data.iconCategories.${id}`) ?? ICON_CATEGORIES.find((c) => c.id === id)?.label ?? id;
export const artLabel = (id: StampArtId, t: T) => t.dynamic(`data.art.${id}.label`) ?? STAMP_ART[id].label;
export const artKeywords = (id: StampArtId, t: T) => t.dynamic(`data.art.${id}.keywords`) ?? STAMP_ART[id].keywords;
export const libraryLabel = (id: BannerLibraryId, t: T) => t.dynamic(`data.library.${id}`) ?? BANNER_LIBRARY[id].label;
export const decorLabel = (id: BannerDecorId, t: T) => t.dynamic(`data.decors.${id}`) ?? BANNER_DECORS[id].label;
export const shapeLabel = (id: ShapeId, t: T) => t.dynamic(`data.shapes.${id}`) ?? STAMP_SHAPES[id].label;
export const brandStyleLabel = (id: BrandStyle, t: T) => t.dynamic(`data.styles.${id}`) ?? BRAND_STYLE_LABELS[id];
export const themeName = (theme: ProTheme, t: T) => t.dynamic(`data.themes.${theme.id}`) ?? theme.name;
export const paletteName = (id: string, t: T) => t.dynamic(`data.palettes.${id}`) ?? PALETTES.find((p) => p.id === id)?.name ?? id;
export const patternLabel = (id: PatternId, t: T) => t.dynamic(`data.patterns.${id}`) ?? PATTERNS[id].label;
export const templateGroupLabel = (id: TemplateGroup, t: T) =>
  t.dynamic(`data.templateGroups.${id}`) ?? TEMPLATE_GROUPS.find((g) => g.id === id)?.label ?? id;
export const templateName = (template: CardTemplate, t: T) => t.dynamic(`data.templates.${template.id}.name`) ?? template.name;
export const templateSector = (template: CardTemplate, t: T) => t.dynamic(`data.templates.${template.id}.sector`) ?? template.sector;
export const sectorLabel = (sector: Sector, t: T) => t.dynamic(`data.sectors.${sector.id}.label`) ?? sector.label;
export const specialtyLabel = (sector: Sector, specialty: Specialty, t: T) =>
  t.dynamic(`data.sectors.${sector.id}.specialties.${specialty.id}.label`) ?? specialty.label;
