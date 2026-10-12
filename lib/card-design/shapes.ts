// Formes des tampons, dessinées dans un carré de 100 × 100 : contour de la case et zone où
// l'icône se place (certaines formes ont leur centre visuel plus haut, comme le cœur).

export type ShapeId =
  | "circle"
  | "squircle"
  | "rounded"
  | "square"
  | "arch"
  | "blob"
  | "hexagon"
  | "pentagon"
  | "octagon"
  | "diamond"
  | "rosette"
  | "burst"
  | "scallop"
  | "quatrefoil"
  | "star"
  | "shield"
  | "heart"
  | "drop"
  | "leaf"
  | "cloud"
  | "bubble"
  | "ticket"
  | "postage";

type Shape = { label: string; path: string; icon: { cx: number; cy: number; size: number } };

const round = (n: number) => Math.round(n * 100) / 100;

// `cy` : centre décalé pour les formes à nombre impair de côtés (pentagone, étoile), qui
// remplissent ainsi le carré de haut en bas.
function polygon(points: number, radius: number, rotationDeg: number, cy = 50): string {
  const steps = Array.from({ length: points }, (_, i) => {
    const angle = ((rotationDeg + (360 / points) * i) * Math.PI) / 180;
    return `${round(50 + radius * Math.cos(angle))} ${round(cy + radius * Math.sin(angle))}`;
  });
  return `M${steps.join("L")}Z`;
}

// Sceau, éclat, étoile : pointes en alternant deux rayons.
function rosette(teeth: number, outer: number, inner: number, cy = 50): string {
  const steps = Array.from({ length: teeth * 2 }, (_, i) => {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = ((-90 + (180 / teeth) * i) * Math.PI) / 180;
    return `${round(50 + radius * Math.cos(angle))} ${round(cy + radius * Math.sin(angle))}`;
  });
  return `M${steps.join("L")}Z`;
}

// Timbre : carré aux bords dentelés (demi-cercles creusés vers l'intérieur, comme une perforation).
function postage(bites: number, margin: number, radius: number): string {
  const far = 100 - margin;
  const length = far - margin;
  const centers = Array.from({ length: bites }, (_, i) => round(margin + (length * (i + 0.5)) / bites));
  const arc = (x: number, y: number) => `A${radius} ${radius} 0 0 0 ${round(x)} ${round(y)}`;
  const top = centers.map((c) => `L${round(c - radius)} ${margin}${arc(c + radius, margin)}`).join("");
  const right = centers.map((c) => `L${far} ${round(c - radius)}${arc(far, c + radius)}`).join("");
  const bottom = [...centers].reverse().map((c) => `L${round(c + radius)} ${far}${arc(c - radius, far)}`).join("");
  const left = [...centers].reverse().map((c) => `L${margin} ${round(c + radius)}${arc(margin, c - radius)}`).join("");
  return `M${margin} ${margin}${top}L${far} ${margin}${right}L${far} ${far}${bottom}L${margin} ${far}${left}Z`;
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
  squircle: { label: "Arrondi doux", path: "M50 2C86 2 98 14 98 50C98 86 86 98 50 98C14 98 2 86 2 50C2 14 14 2 50 2Z", icon: { cx: 50, cy: 50, size: 54 } },
  rounded: {
    label: "Carré arrondi",
    path: "M26 2H74A24 24 0 0 1 98 26V74A24 24 0 0 1 74 98H26A24 24 0 0 1 2 74V26A24 24 0 0 1 26 2Z",
    icon: CENTER,
  },
  square: { label: "Carré", path: "M10 2H90A8 8 0 0 1 98 10V90A8 8 0 0 1 90 98H10A8 8 0 0 1 2 90V10A8 8 0 0 1 10 2Z", icon: CENTER },
  arch: { label: "Arche", path: "M8 96V48A42 42 0 0 1 92 48V96Z", icon: { cx: 50, cy: 58, size: 44 } },
  blob: { label: "Galet", path: "M54 4C78 5 96 22 96 47C96 74 76 96 49 96C23 96 4 77 4 51C4 25 28 3 54 4Z", icon: { cx: 50, cy: 50, size: 50 } },
  hexagon: { label: "Hexagone", path: polygon(6, 50, -90), icon: { cx: 50, cy: 50, size: 48 } },
  pentagon: { label: "Pentagone", path: polygon(5, 50, -90, 54.8), icon: { cx: 50, cy: 56, size: 44 } },
  octagon: { label: "Octogone", path: polygon(8, 50, 22.5), icon: CENTER },
  diamond: {
    label: "Losange",
    path: "M42.9 6.1Q50 0 57.1 6.1L93.9 42.9Q100 50 93.9 57.1L57.1 93.9Q50 100 42.9 93.9L6.1 57.1Q0 50 6.1 42.9Z",
    icon: { cx: 50, cy: 50, size: 42 },
  },
  rosette: { label: "Sceau", path: rosette(16, 49, 43), icon: { cx: 50, cy: 50, size: 48 } },
  burst: { label: "Éclat", path: rosette(12, 50, 39), icon: { cx: 50, cy: 50, size: 44 } },
  scallop: { label: "Fleur", path: scallop(12, 42, 11.5), icon: { cx: 50, cy: 50, size: 48 } },
  quatrefoil: { label: "Trèfle", path: "M27 27A23 23 0 1 1 73 27A23 23 0 1 1 73 73A23 23 0 1 1 27 73A23 23 0 1 1 27 27Z", icon: { cx: 50, cy: 50, size: 46 } },
  star: { label: "Étoile", path: rosette(5, 50, 25, 54.8), icon: { cx: 50, cy: 57, size: 28 } },
  shield: { label: "Écusson", path: "M50 3L90 17V48C90 72 72 89 50 97C28 89 10 72 10 48V17Z", icon: { cx: 50, cy: 46, size: 44 } },
  heart: {
    label: "Cœur",
    path: "M50 92C20 72 4 55 4 34C4 18 16 6 31 6C40 6 46 11 50 17C54 11 60 6 69 6C84 6 96 18 96 34C96 55 80 72 50 92Z",
    icon: { cx: 50, cy: 42, size: 38 },
  },
  drop: { label: "Goutte", path: "M50 3C50 3 15 42 15 62A35 35 0 0 0 85 62C85 42 50 3 50 3Z", icon: { cx: 50, cy: 62, size: 38 } },
  leaf: { label: "Feuille", path: "M10 90C10 42 42 10 90 10C90 58 58 90 10 90Z", icon: { cx: 50, cy: 50, size: 34 } },
  cloud: {
    label: "Nuage",
    path: "M27 82C14.3 82 4 71.9 4 59.4C4 48 12.5 38.6 23.6 37.2C26.3 23.9 38 14 52 14C66.3 14 78.2 24.4 80.5 38.1C90.4 39.9 96 48.8 96 59.4C96 71.9 86.3 82 73.6 82Z",
    icon: { cx: 50, cy: 54, size: 38 },
  },
  bubble: {
    label: "Bulle",
    path: "M22 4H78A18 18 0 0 1 96 22V62A18 18 0 0 1 78 80H44L24 97V80H22A18 18 0 0 1 4 62V22A18 18 0 0 1 22 4Z",
    icon: { cx: 50, cy: 42, size: 44 },
  },
  ticket: {
    label: "Ticket",
    path: "M10 14H90A8 8 0 0 1 98 22V40A10 10 0 0 0 98 60V78A8 8 0 0 1 90 86H10A8 8 0 0 1 2 78V60A10 10 0 0 0 2 40V22A8 8 0 0 1 10 14Z",
    icon: { cx: 50, cy: 50, size: 40 },
  },
  postage: { label: "Timbre", path: postage(6, 4, 3.4), icon: { cx: 50, cy: 50, size: 48 } },
};

export const SHAPE_IDS = Object.keys(STAMP_SHAPES) as [ShapeId, ...ShapeId[]];
