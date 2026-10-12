// Dessin du bandeau (lib/card-design/render.ts) en éléments React : même géométrie que les
// images Apple et Google, sans HTML injecté. Les cases gagnées depuis l'affichage précédent
// « s'impriment » une à une.
import { createElement, type ReactNode } from "react";
import type { SvgNode } from "@/lib/card-design/render";

const REACT_NAMES: Record<string, string> = {
  "stroke-width": "strokeWidth",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-opacity": "strokeOpacity",
  "fill-opacity": "fillOpacity",
  "stroke-dasharray": "strokeDasharray",
};

function props(attrs: SvgNode["attrs"]): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(attrs)) out[REACT_NAMES[key] ?? key] = value;
  return out;
}

function render(node: SvgNode, key: number): ReactNode {
  return createElement(node.tag, { key, ...props(node.attrs) }, node.children?.map(render));
}

export function SvgTree({
  node,
  label,
  className = "",
  fresh,
}: {
  node: SvgNode;
  label?: string; // absent : dessin décoratif, ignoré des lecteurs d'écran
  className?: string;
  fresh?: { from: number; to: number }; // cases à animer (indices des enfants directs)
}) {
  // La taille suit le conteneur : largeur et hauteur du dessin ne sont pas reprises.
  const root = Object.fromEntries(Object.entries(node.attrs).filter(([key]) => key !== "width" && key !== "height"));
  return (
    <svg
      preserveAspectRatio="xMidYMid meet"
      {...props(root)}
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className={className}
    >
      {node.children?.map((child, i) =>
        fresh && i >= fresh.from && i < fresh.to ? (
          <g key={i} transform={String(child.attrs.transform ?? "")}>
            <g className="animate-stamp-in" style={{ transformBox: "fill-box", transformOrigin: "center", animationDelay: `${(i - fresh.from) * 90}ms` }}>
              {child.children?.map(render)}
            </g>
          </g>
        ) : (
          render(child, i)
        ),
      )}
    </svg>
  );
}
