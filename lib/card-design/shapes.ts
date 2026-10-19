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
  | "postage"
  | "cup"
  | "bean"
  | "scissors"
  | "mustache"
  | "cone"
  | "pizza"
  | "crown"
  | "paw"
  | "tag"
  | "capsule"
  | "house"
  | "daisy"
  | "gear";

// `silhouette` : forme d'objet (tasse, ciseaux…), plus parlante sans icône ; l'éditeur le signale.
type Shape = { label: string; path: string; icon: { cx: number; cy: number; size: number }; silhouette?: boolean };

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

// Marguerite : pétales ronds (arcs de plus d'un demi-cercle) entre des points répartis sur un cercle.
function petals(count: number, radius: number, petal: number): string {
  const point = (i: number) => {
    const angle = ((-90 - 180 / count + (360 / count) * i) * Math.PI) / 180;
    return `${round(50 + radius * Math.cos(angle))} ${round(50 + radius * Math.sin(angle))}`;
  };
  const arcs = Array.from({ length: count }, (_, i) => `A${petal} ${petal} 0 1 1 ${point(i + 1)}`);
  return `M${point(0)}${arcs.join("")}Z`;
}

// Engrenage : dents à sommet plat, reliées par des arcs du cercle de base.
function gear(teeth: number, outer: number, inner: number): string {
  const at = (radius: number, deg: number) => {
    const angle = ((deg - 90) * Math.PI) / 180;
    return `${round(50 + radius * Math.cos(angle))} ${round(50 + radius * Math.sin(angle))}`;
  };
  const step = 360 / teeth;
  const parts = Array.from({ length: teeth }, (_, i) => {
    const a = step * i;
    return `${i === 0 ? "M" : "A"}${i === 0 ? "" : `${inner} ${inner} 0 0 1 `}${at(inner, a - step * 0.3)}L${at(outer, a - step * 0.17)}L${at(outer, a + step * 0.17)}L${at(inner, a + step * 0.3)}`;
  });
  return `${parts.join("")}A${inner} ${inner} 0 0 1 ${at(inner, -step * 0.3)}Z`;
}

// Ellipse (éventuellement tournée) en deux arcs ; `clockwise` règle le sens du tracé : les parties
// d'une forme tracées dans le même sens s'additionnent, en sens contraire elles se creusent.
function ellipse(cx: number, cy: number, rx: number, ry: number, deg = 0, clockwise = true): string {
  const angle = (deg * Math.PI) / 180;
  const dx = rx * Math.cos(angle);
  const dy = rx * Math.sin(angle);
  const sweep = clockwise ? 1 : 0;
  const a = `${round(cx - dx)} ${round(cy - dy)}`;
  const b = `${round(cx + dx)} ${round(cy + dy)}`;
  return `M${a}A${rx} ${ry} ${deg} 1 ${sweep} ${b}A${rx} ${ry} ${deg} 1 ${sweep} ${a}Z`;
}

// Ciseaux ouverts : deux anneaux (creusés) et deux lames qui se croisent au pivot.
function scissors(): string {
  const ring = (cx: number) => `${ellipse(cx, 78, 15, 15)}${ellipse(cx, 78, 8, 8, 0, false)}`;
  const left = "M31.8 64.4L84 9Q89 5 88.5 10Q70 42 40.2 71.6Z";
  const right = "M68.2 64.4L59.8 71.6Q30 42 11.5 10Q11 5 16 9Z"; // symétrique, tracé dans le même sens
  return `${left}${right}${ring(27)}${ring(73)}`;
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
  // Silhouettes de métier : la case prend la forme de l'objet.
  cup: {
    label: "Tasse",
    path: "M12 24H76V32C88 30 97 38 97 50C97 63 86 71 72 71C67 84 57 92 44 92C30 92 19 83 16 70ZM76 41C76 50 75 56 73 62C82 61 87 56 87 50C87 44 82 40 76 41Z",
    icon: { cx: 44, cy: 54, size: 38 },
    silhouette: true,
  },
  bean: {
    label: "Grain de café",
    path: `${ellipse(50, 50, 45, 33, -35, false)}M24 70C36 56 44 64 50 50C56 36 64 44 76 30C67.6 48.8 59.6 40.8 53.6 54.8C47.6 68.8 39.6 60.8 24 70Z`,
    icon: { cx: 50, cy: 50, size: 30 },
    silhouette: true,
  },
  scissors: { label: "Ciseaux", path: scissors(), icon: { cx: 50, cy: 53, size: 14 }, silhouette: true },
  mustache: {
    label: "Moustache",
    path: "M50 36C58 24 72 24 80 32C86 38 92 36 96 22C99 44 88 62 72 62C62 62 55 58 50 66C45 58 38 62 28 62C12 62 1 44 4 22C8 36 14 38 20 32C28 24 42 24 50 36Z",
    icon: { cx: 50, cy: 48, size: 16 },
    silhouette: true,
  },
  cone: {
    label: "Cornet",
    path: "M18 46A32 32 0 1 1 82 46C85 52 80 56 74 53L52.5 93Q50 97 47.5 93L26 53C20 56 15 52 18 46Z",
    icon: { cx: 50, cy: 33, size: 34 },
    silhouette: true,
  },
  pizza: { label: "Part de pizza", path: "M6 20Q50 2 94 20L56 91Q50 99 44 91Z", icon: { cx: 50, cy: 38, size: 32 }, silhouette: true },
  crown: { label: "Couronne", path: "M8 28L30 50L50 12L70 50L92 28L85 82Q84 88 78 88H22Q16 88 15 82Z", icon: { cx: 50, cy: 66, size: 30 }, silhouette: true },
  paw: {
    label: "Patte",
    path: `M50 46C64 46 80 62 80 76C80 88 70 93 60 90C55 89 53 87 50 87C47 87 45 89 40 90C30 93 20 88 20 76C20 62 36 46 50 46Z${ellipse(17, 45, 12, 9, 70)}${ellipse(37, 20, 13, 10, 80)}${ellipse(63, 20, 13, 10, 100)}${ellipse(83, 45, 12, 9, 110)}`,
    icon: { cx: 50, cy: 70, size: 28 },
    silhouette: true,
  },
  tag: {
    label: "Étiquette",
    path: `M30 18H90A6 6 0 0 1 96 24V76A6 6 0 0 1 90 82H30L4 50Z${ellipse(22, 50, 6, 6, 0, false)}`,
    icon: { cx: 61, cy: 50, size: 40 },
  },
  capsule: {
    label: "Gélule",
    path: "M50 83.94L83.94 50A24 24 0 0 0 50 16.06L16.06 50A24 24 0 0 0 50 83.94ZM35.5 33.38L66.62 64.5L64.5 66.62L33.38 35.5Z",
    icon: { cx: 61, cy: 39, size: 24 },
    silhouette: true,
  },
  house: { label: "Maison", path: "M50 5L95 45H84V93H16V45H5Z", icon: { cx: 50, cy: 66, size: 36 } },
  daisy: { label: "Marguerite", path: petals(6, 26, 15), icon: { cx: 50, cy: 50, size: 40 } },
  gear: { label: "Engrenage", path: gear(10, 49, 39), icon: { cx: 50, cy: 50, size: 44 } },
};

export const SHAPE_IDS = Object.keys(STAMP_SHAPES) as [ShapeId, ...ShapeId[]];
