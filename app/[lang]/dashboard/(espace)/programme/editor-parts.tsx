"use client";

// Briques communes aux onglets de l'éditeur de carte (sections, pastilles de choix, vignettes).
import type { ReactNode } from "react";
import { mediaPath } from "@/lib/card-design/banner";
import { stampArtPath } from "@/lib/card-design/library";
import type { CardState, RenderAssets } from "@/lib/card-design/render";
import type { CardDesign } from "@/lib/card-design/schema";

export type DesignEditorProps = {
  design: CardDesign;
  onChange: (design: CardDesign) => void;
  type: "stamps" | "points";
  goal: number;
  slug: string;
  readOnly: boolean;
  previewState: CardState;
};

export function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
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

// Rangée de pastilles (un seul choix), qui défile horizontalement sur téléphone.
export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
  wrap = false,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  wrap?: boolean; // sur plusieurs lignes plutôt qu'en défilement
}) {
  return (
    <div role="radiogroup" aria-label={label} className={wrap ? "flex flex-wrap gap-1.5" : "scroller-x -mx-1 flex gap-1.5 px-1 py-0.5"}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={value === option.id}
          onClick={() => onChange(option.id)}
          className={`h-8 shrink-0 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
            value === option.id ? "bg-brand text-on-brand" : "bg-fill text-ink hover:bg-fill-strong"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export const TILE =
  "rounded-xl transition-[box-shadow,background-color] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:active:scale-100";
export const tileState = (selected: boolean) => (selected ? "bg-brand-soft ring-2 ring-brand" : "hover:bg-fill");

export function logoUrlOf(design: CardDesign, slug: string): string | null {
  return design.logo.mediaId ? mediaPath(slug, design.logo.mediaId) : null;
}

export function backdropUrlOf(design: CardDesign, slug: string): string | null {
  return design.backdrop.kind === "image" ? mediaPath(slug, design.backdrop.mediaId) : null;
}

export function assetsOf(design: CardDesign, slug: string): RenderAssets {
  return { art: stampArtPath, logo: logoUrlOf(design, slug) };
}
