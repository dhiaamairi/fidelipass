// Formes des tampons, dessinées dans un carré de 100 × 100 : contour de la case et zone où
// l'icône se place (certaines formes ont leur centre visuel plus haut, comme le cœur).

export type ShapeId = "circle" | "rounded" | "square" | "hexagon" | "octagon" | "rosette" | "scallop" | "shield" | "heart";

type Shape = { label: string; path: string; icon: { cx: number; cy: number; size: number } };

const round = (n: number) => Math.round(n * 100) / 100;

function polygon(points: number, radius: number, rotationDeg: number): string {
  const steps = Array.from({ length: points }, (_, i) => {
    const angle = ((rotationDeg + (360 / points) * i) * Math.PI) / 180;
    return `${round(50 + radius * Math.cos(angle))} ${round(50 + radius * Math.sin(angle))}`;
  });
  return `M${steps.join("L")}Z`;
}

// Sceau : couronne de petites dents (alternance de deux rayons).
function rosette(teeth: number, outer: number, inner: number): string {
  const steps = Array.from({ length: teeth * 2 }, (_, i) => {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = ((-90 + (180 / teeth) * i) * Math.PI) / 180;
    return `${round(50 + radius * Math.cos(angle))} ${round(50 + radius * Math.sin(angle))}`;
  });
  return `M${steps.join("L")}Z`;
}

// Fleur : des arcs bombés vers l'extérieur entre des points régulièrement répartis.
function scallop(bumps: number, radius: number, bump: number): string {
  const point = (i: number) => {
    const angle = ((-90 + (360 / bumps) * i) * Math.PI) / 180;
    return `${round(50 + radius * Math.cos(angle))} ${round(50 + radius * Math.sin(angle))}`;
  };
  const arcs = Array.from({ length: bumps }, (_, i) => `A${bump} ${bump} 0 0 1 ${point(i + 1)}`);
  return `M${point(0)}${arcs.join("")}Z`;
}

const CENTER = { cx: 50, cy: 50, size: 52 };

export const STAMP_SHAPES: Record<ShapeId, Shape> = {
  circle: { label: "Rond", path: "M2 50A48 48 0 1 0 98 50A48 48 0 1 0 2 50Z", icon: CENTER },
  rounded: {
    label: "Carré arrondi",
    path: "M26 2H74A24 24 0 0 1 98 26V74A24 24 0 0 1 74 98H26A24 24 0 0 1 2 74V26A24 24 0 0 1 26 2Z",
    icon: CENTER,
  },
  square: { label: "Carré", path: "M10 2H90A8 8 0 0 1 98 10V90A8 8 0 0 1 90 98H10A8 8 0 0 1 2 90V10A8 8 0 0 1 10 2Z", icon: CENTER },
  hexagon: { label: "Hexagone", path: polygon(6, 50, -90), icon: { cx: 50, cy: 50, size: 48 } },
  octagon: { label: "Octogone", path: polygon(8, 50, 22.5), icon: CENTER },
  rosette: { label: "Sceau", path: rosette(16, 49, 43), icon: { cx: 50, cy: 50, size: 48 } },
  scallop: { label: "Fleur", path: scallop(12, 42, 11.5), icon: { cx: 50, cy: 50, size: 48 } },
  shield: { label: "Écusson", path: "M50 3L90 17V48C90 72 72 89 50 97C28 89 10 72 10 48V17Z", icon: { cx: 50, cy: 46, size: 44 } },
  heart: {
    label: "Cœur",
    path: "M50 92C20 72 4 55 4 34C4 18 16 6 31 6C40 6 46 11 50 17C54 11 60 6 69 6C84 6 96 18 96 34C96 55 80 72 50 92Z",
    icon: { cx: 50, cy: 42, size: 38 },
  },
};

export const SHAPE_IDS = Object.keys(STAMP_SHAPES) as [ShapeId, ...ShapeId[]];
