// Icônes au trait dessinées pour FidéliPass, pour les métiers que Lucide ne couvre pas (dent,
// peigne, rasoir, vernis…). Même grammaire que Lucide : grille 24 × 24, trait de 2, extrémités
// arrondies, une marge d'un point ; l'épaisseur réelle suit le réglage du design.
import type { IconCategory, IconNode } from "./icons";

type Icon = { label: string; category: IconCategory; keywords: string; nodes: readonly IconNode[] };

export const FIDELIPASS_ICONS = {
  tooth: {
    label: "Dent",
    category: "health",
    keywords: "dentiste dentaire sourire",
    nodes: [
      ["path", { d: "M7 3C4.8 3 3.5 4.8 3.5 7.2c0 2.2.8 3.8 1.5 6l1.3 6.2c.2 1 .9 1.6 1.7 1.6.9 0 1.4-.7 1.6-1.6l1-3.8c.2-.7.7-1.1 1.4-1.1s1.2.4 1.4 1.1l1 3.8c.2.9.7 1.6 1.6 1.6.8 0 1.5-.6 1.7-1.6l1.3-6.2c.7-2.2 1.5-3.8 1.5-6C20.5 4.8 19.2 3 17 3c-1.6 0-2.7 1-5 1S8.6 3 7 3Z" }],
    ],
  },
  comb: {
    label: "Peigne",
    category: "beauty",
    keywords: "coiffeur coiffure barbier",
    nodes: [
      ["rect", { x: "2", y: "5", width: "20", height: "5", rx: "1.5" }],
      ["path", { d: "M5 10v8M8.5 10v8M12 10v8M15.5 10v8M19 10v5" }],
    ],
  },
  razor: {
    label: "Rasoir",
    category: "beauty",
    keywords: "barbier rasage barbe",
    nodes: [
      ["rect", { x: "4", y: "3", width: "16", height: "5", rx: "1.5" }],
      ["path", { d: "M7 5.5h10" }],
      ["path", { d: "M12 8v10.5" }],
      ["path", { d: "M10 12h4M10 15h4" }],
      ["circle", { cx: "12", cy: "20", r: "1.5" }],
    ],
  },
  "nail-polish": {
    label: "Vernis",
    category: "beauty",
    keywords: "onglerie ongles manucure",
    nodes: [
      ["rect", { x: "9", y: "2", width: "6", height: "7", rx: "1" }],
      ["path", { d: "M6.5 12.5A2.5 2.5 0 0 1 9 10h6a2.5 2.5 0 0 1 2.5 2.5V19a3 3 0 0 1-3 3h-5a3 3 0 0 1-3-3Z" }],
      ["path", { d: "M10 14v4" }],
    ],
  },
  lipstick: {
    label: "Rouge à lèvres",
    category: "beauty",
    keywords: "maquillage make-up beauté",
    nodes: [
      ["rect", { x: "8", y: "14", width: "8", height: "8", rx: "1" }],
      ["path", { d: "M9 14v-4h6v4" }],
      ["path", { d: "M10 10V6.5l4-3V10" }],
    ],
  },
  "hair-dryer": {
    label: "Sèche-cheveux",
    category: "beauty",
    keywords: "coiffure brushing salon",
    nodes: [
      ["circle", { cx: "9", cy: "9", r: "6" }],
      ["circle", { cx: "9", cy: "9", r: "2" }],
      ["path", { d: "M14.5 6H20a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-5.5" }],
      ["path", { d: "M7.5 15 7 21h3.5l1-6.3" }],
    ],
  },
  burger: {
    label: "Burger",
    category: "food",
    keywords: "snack hamburger fast-food",
    nodes: [
      ["path", { d: "M4 11C4 7 7.6 4 12 4s8 3 8 7Z" }],
      ["path", { d: "M3 14.5c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1" }],
      ["path", { d: "M4.5 17.5h15a.5.5 0 0 1 .5.5 3 3 0 0 1-3 3H7a3 3 0 0 1-3-3 .5.5 0 0 1 .5-.5Z" }],
      ["path", { d: "M10 7.5h.01M14 7.5h.01" }],
    ],
  },
  fries: {
    label: "Frites",
    category: "food",
    keywords: "snack friterie",
    nodes: [
      ["path", { d: "M8 10V4M11 9.5V2.5M14 9.5V3.5M17 10V5" }],
      ["path", { d: "M5 10c2.3 1.5 4.7 1.5 7 0s4.7-1.5 7 0l-1.6 10.4a2 2 0 0 1-2 1.6H8.6a2 2 0 0 1-2-1.6Z" }],
    ],
  },
  taco: {
    label: "Tacos",
    category: "food",
    keywords: "mexicain street food",
    nodes: [
      ["path", { d: "M3 19a9 9 0 0 1 18 0Z" }],
      ["path", { d: "M4.5 13c1-1.2 2.2-1.6 3.2-1.1.9-1.3 2.4-1.9 4.3-1.9s3.4.6 4.3 1.9c1-.5 2.2-.1 3.2 1.1" }],
      ["path", { d: "M9 15.5h.01M12 14.5h.01M15 15.5h.01" }],
    ],
  },
  sushi: {
    label: "Maki",
    category: "food",
    keywords: "sushi japonais",
    nodes: [
      ["circle", { cx: "12", cy: "12", r: "9" }],
      ["circle", { cx: "12", cy: "12", r: "4.5" }],
      ["path", { d: "M11 11h.01M13 13h.01" }],
    ],
  },
  ramen: {
    label: "Bol de ramen",
    category: "food",
    keywords: "asiatique nouilles soupe japonais",
    nodes: [
      ["path", { d: "M3 12h18a9 9 0 0 1-18 0Z" }],
      ["path", { d: "M8 21h8" }],
      ["path", { d: "M8 12c0-2 1.5-2 1.5-4M12 12c0-2 1.5-2 1.5-4" }],
      ["path", { d: "M15 9 21 3M17.5 10.5 22 6" }],
    ],
  },
  kebab: {
    label: "Kebab",
    category: "food",
    keywords: "doner snack grec",
    nodes: [
      ["path", { d: "M12 2v20" }],
      ["path", { d: "M7.5 5h9L15 17H9Z" }],
      ["path", { d: "M8 9h8M8.6 13h6.8" }],
      ["path", { d: "M9 21h6" }],
    ],
  },
  "hot-dog": {
    label: "Hot-dog",
    category: "food",
    keywords: "snack street food",
    nodes: [
      ["path", { d: "M5.5 10h13a2 2 0 0 1 0 4h-13a2 2 0 0 1 0-4Z" }],
      ["path", { d: "M3 13.5C3 17 7 19 12 19s9-2 9-5.5" }],
      ["path", { d: "M7 12l1.5-1 1.5 1 1.5-1 1.5 1 1.5-1 1.5 1 1.5-1" }],
    ],
  },
  cupcake: {
    label: "Cupcake",
    category: "cafe",
    keywords: "pâtisserie gâteau anniversaire",
    nodes: [
      ["path", { d: "M5.5 13 7 21h10l1.5-8" }],
      ["path", { d: "M10 13l.5 8M14 13l-.5 8" }],
      ["path", { d: "M5 13a3 3 0 0 1 1-5.6A4 4 0 0 1 12 5a4 4 0 0 1 6 2.4A3 3 0 0 1 19 13Z" }],
      ["path", { d: "M12 5V3" }],
    ],
  },
  baguette: {
    label: "Baguette",
    category: "cafe",
    keywords: "boulangerie pain",
    nodes: [
      ["path", { d: "M4.6 19.4c-2-2-.9-5.1 2.5-8.5l3.8-3.8C14.3 3.7 17.4 2.6 19.4 4.6s.9 5.1-2.5 8.5l-3.8 3.8c-3.4 3.4-6.5 4.5-8.5 2.5Z" }],
      ["path", { d: "M8.5 12.5l2 2M11.5 9.5l2 2M14.5 6.5l2 2" }],
    ],
  },
  cheese: {
    label: "Fromage",
    category: "food",
    keywords: "fromagerie crèmerie",
    nodes: [
      ["path", { d: "M2 15 18.5 5.5 22 10v8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z" }],
      ["path", { d: "M2 15h20" }],
      ["circle", { cx: "8", cy: "17", r: "0.5" }],
      ["circle", { cx: "14.5", cy: "17", r: "0.5" }],
      ["circle", { cx: "16", cy: "11.5", r: "0.5" }],
    ],
  },
  "wine-bottle": {
    label: "Bouteille de vin",
    category: "drinks",
    keywords: "cave caviste vin",
    nodes: [
      ["path", { d: "M10 2h4v4.5c0 1 .5 1.6 1.2 2.4.9 1 1.8 2.2 1.8 4.1v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-7c0-1.9.9-3.1 1.8-4.1.7-.8 1.2-1.4 1.2-2.4Z" }],
      ["path", { d: "M7 14h10M7 18h10" }],
    ],
  },
  teapot: {
    label: "Théière",
    category: "drinks",
    keywords: "thé salon de thé infusion",
    nodes: [
      ["path", { d: "M5 11h12v3a6 6 0 0 1-6 6 6 6 0 0 1-6-6Z" }],
      ["path", { d: "M17 13.5 21 10v4.5L17 17" }],
      ["path", { d: "M5 12.5H4a2 2 0 0 0 0 4h1.5" }],
      ["path", { d: "M8 11a3 3 0 0 1 6 0" }],
      ["path", { d: "M11 8V6" }],
    ],
  },
  "bubble-tea": {
    label: "Bubble tea",
    category: "drinks",
    keywords: "boisson thé perles",
    nodes: [
      ["path", { d: "M6 8h12l-1.5 13h-9Z" }],
      ["path", { d: "M5 8h14" }],
      ["path", { d: "M7 8a5 3.5 0 0 1 10 0" }],
      ["path", { d: "M14 2l-1 8" }],
      ["path", { d: "M9.5 17h.01M12 18.5h.01M14.5 17h.01" }],
    ],
  },
  shoe: {
    label: "Chaussure",
    category: "shops",
    keywords: "cordonnerie chausseur basket",
    nodes: [
      ["path", { d: "M2 17v-4l3-7 4 3.5 5 3 6 1.5c1.2.3 2 1.2 2 2.4V17a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z" }],
      ["path", { d: "M2 15h20" }],
      ["path", { d: "M8 10.5 9.5 9M10.8 12.3l1.5-1.5" }],
    ],
  },
  spool: {
    label: "Bobine de fil",
    category: "services",
    keywords: "couture retouche mercerie",
    nodes: [
      ["path", { d: "M5 3h14M5 21h14" }],
      ["path", { d: "M7 3v18M17 3v18" }],
      ["path", { d: "M7 8l10 2.5M7 12l10 2.5M7 16l10 2.5" }],
    ],
  },
  "steering-wheel": {
    label: "Volant",
    category: "mobility",
    keywords: "auto-école conduite permis",
    nodes: [
      ["circle", { cx: "12", cy: "12", r: "9" }],
      ["circle", { cx: "12", cy: "12", r: "2.5" }],
      ["path", { d: "M12 14.5V21M9.6 11.3 3.4 9.6M14.4 11.3l6.2-1.7" }],
    ],
  },
  lotus: {
    label: "Lotus",
    category: "beauty",
    keywords: "yoga spa zen massage",
    nodes: [
      ["path", { d: "M12 4c2 2.5 2 6.5 0 9-2-2.5-2-6.5 0-9Z" }],
      ["path", { d: "M12 13c-1.5-3-4.5-4.5-8-4 0 4 3.5 6.5 8 4Z" }],
      ["path", { d: "M12 13c1.5-3 4.5-4.5 8-4 0 4-3.5 6.5-8 4Z" }],
      ["path", { d: "M3.5 17.5c3 2 14 2 17 0" }],
    ],
  },
  stones: {
    label: "Galets",
    category: "beauty",
    keywords: "spa massage bien-être zen",
    nodes: [
      ["ellipse", { cx: "12", cy: "18.5", rx: "8", ry: "2.5" }],
      ["ellipse", { cx: "12", cy: "12.5", rx: "6", ry: "2.3" }],
      ["ellipse", { cx: "12", cy: "7", rx: "4", ry: "2" }],
    ],
  },
  "mortar-pestle": {
    label: "Mortier",
    category: "health",
    keywords: "pharmacie herboristerie préparation",
    nodes: [
      ["path", { d: "M4 11h16a8 8 0 0 1-16 0Z" }],
      ["path", { d: "M9 21.5h6M12 19v2.5" }],
      ["path", { d: "M13.5 11 18.6 3.3a1.5 1.5 0 0 1 2.5 1.6L16.5 11" }],
    ],
  },
  "car-wash": {
    label: "Lavage",
    category: "mobility",
    keywords: "lavage auto station",
    nodes: [
      ["path", { d: "M5 17h14v-3.5l-1.6-4A2 2 0 0 0 15.5 8h-7a2 2 0 0 0-1.9 1.5L5 13.5Z" }],
      ["path", { d: "M5 13.5h14" }],
      ["path", { d: "M7 17v2M17 17v2" }],
      ["path", { d: "M8 2.5c0 1-1 1.5-1 2.5a1 1 0 0 0 2 0c0-1-1-1.5-1-2.5ZM12 1.5c0 1-1 1.5-1 2.5a1 1 0 0 0 2 0c0-1-1-1.5-1-2.5ZM16 2.5c0 1-1 1.5-1 2.5a1 1 0 0 0 2 0c0-1-1-1.5-1-2.5Z" }],
    ],
  },
  // Barbier et beauté
  mustache: {
    label: "Moustache",
    category: "beauty",
    keywords: "barbier barbe rétro",
    nodes: [
      ["path", { d: "M12 10.5c-1.6-2-4.6-2.3-6.4-.8-1 .8-1.5 2.4-3.1 2.1.4 2.6 2.4 4 4.8 3.7 2-.2 3.6-1.3 4.7-2.6 1.1 1.3 2.7 2.4 4.7 2.6 2.4.3 4.4-1.1 4.8-3.7-1.6.3-2.1-1.3-3.1-2.1-1.8-1.5-4.8-1.2-6.4.8Z" }],
    ],
  },
  beard: {
    label: "Barbe",
    category: "beauty",
    keywords: "barbier taille de barbe",
    nodes: [
      ["path", { d: "M5 3v6c0 6 3 11 7 12 4-1 7-6 7-12V3" }],
      ["path", { d: "M8 11.5c1.5-1.2 2.8-1.2 4 0 1.2-1.2 2.5-1.2 4 0" }],
      ["path", { d: "M9.5 15c1.5.8 3.5.8 5 0" }],
    ],
  },
  "barber-pole": {
    label: "Enseigne de barbier",
    category: "beauty",
    keywords: "barbier coiffeur salon",
    nodes: [
      ["path", { d: "M8 2h8M8 22h8" }],
      ["rect", { x: "9", y: "4", width: "6", height: "16", rx: "1" }],
      ["path", { d: "M9 9l6-3.5M9 14l6-3.5M9 19l6-3.5" }],
    ],
  },
  "hair-clipper": {
    label: "Tondeuse",
    category: "beauty",
    keywords: "barbier coupe dégradé",
    nodes: [
      ["path", { d: "M9 1v2M11 1v2M13 1v2M15 1v2" }],
      ["path", { d: "M7 3h10v5a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1Z" }],
      ["path", { d: "M8 9h8l-1 11a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2Z" }],
      ["path", { d: "M12 13v3" }],
    ],
  },
  "shaving-brush": {
    label: "Blaireau",
    category: "beauty",
    keywords: "barbier rasage mousse",
    nodes: [
      ["path", { d: "M7 11c0-5 2.2-8 5-8s5 3 5 8Z" }],
      ["path", { d: "M8 11h8l-1 3H9Z" }],
      ["path", { d: "M9.5 14h5l-.5 6.5a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5Z" }],
    ],
  },
  eyelash: {
    label: "Cils",
    category: "beauty",
    keywords: "extension de cils regard maquillage",
    nodes: [
      ["path", { d: "M2 10c2.7 3.8 6.2 5.5 10 5.5s7.3-1.7 10-5.5" }],
      ["path", { d: "M4.5 13 3 15.5M8.5 15l-.7 3M12 15.5v3M15.5 15l.7 3M19.5 13l1.5 2.5" }],
    ],
  },
  mirror: {
    label: "Miroir",
    category: "beauty",
    keywords: "salon coiffure maquillage",
    nodes: [
      ["ellipse", { cx: "12", cy: "9", rx: "6", ry: "7" }],
      ["path", { d: "M12 16v6" }],
      ["path", { d: "M9 7a3.5 3.5 0 0 1 2.5-2.5" }],
    ],
  },
  perfume: {
    label: "Parfum",
    category: "beauty",
    keywords: "parfumerie flacon senteur",
    nodes: [
      ["rect", { x: "9", y: "2", width: "6", height: "4", rx: "1" }],
      ["path", { d: "M10.5 6v2.5M13.5 6v2.5" }],
      ["rect", { x: "5", y: "8.5", width: "14", height: "13", rx: "3" }],
      ["path", { d: "M17.5 4h2.5M17.5 2l2-1M17.5 6l2 1" }],
    ],
  },
  // Café et boulangerie
  "takeaway-cup": {
    label: "Gobelet",
    category: "cafe",
    keywords: "café à emporter coffee shop",
    nodes: [
      ["path", { d: "M5 7h14" }],
      ["path", { d: "M6 7l.6-2.4A2 2 0 0 1 8.5 3h7a2 2 0 0 1 1.9 1.6L18 7" }],
      ["path", { d: "M6.5 7l1.4 13.2a2 2 0 0 0 2 1.8h4.2a2 2 0 0 0 2-1.8L17.5 7" }],
      ["path", { d: "M7.2 12h9.6M7.7 17h8.6" }],
    ],
  },
  "moka-pot": {
    label: "Cafetière italienne",
    category: "cafe",
    keywords: "café moka expresso",
    nodes: [
      ["path", { d: "M12 1.5V3M8.5 3h7" }],
      ["path", { d: "M8 3l1 7h6l1-7" }],
      ["path", { d: "M9 10l-1.5 11h9L15 10Z" }],
      ["path", { d: "M8 3 5.5 5" }],
      ["path", { d: "M16 4.5h1.5A1.5 1.5 0 0 1 19 6v2.5a2.5 2.5 0 0 1-2.5 2.5H15" }],
    ],
  },
  "espresso-machine": {
    label: "Machine à expresso",
    category: "cafe",
    keywords: "café bar barista",
    nodes: [
      ["rect", { x: "3", y: "2", width: "18", height: "5", rx: "1" }],
      ["path", { d: "M5 7v14M19 7v14M3 21h18" }],
      ["path", { d: "M9 7v2h6V7" }],
      ["path", { d: "M12 11v1" }],
      ["path", { d: "M9.5 14h5v2a2.5 2.5 0 0 1-5 0Z" }],
    ],
  },
  bread: {
    label: "Miche de pain",
    category: "cafe",
    keywords: "boulangerie pain de campagne",
    nodes: [
      ["path", { d: "M3 16a9 8 0 0 1 18 0 2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" }],
      ["path", { d: "M8 10.5l1.5 2.5M12 9.5v3M16 10.5 14.5 13" }],
    ],
  },
  muffin: {
    label: "Muffin",
    category: "cafe",
    keywords: "pâtisserie goûter brunch",
    nodes: [
      ["path", { d: "M5 12a7 6.5 0 0 1 14 0Z" }],
      ["path", { d: "M5 12h14l-2 9H7Z" }],
      ["path", { d: "M10 12l.5 9M14 12l-.5 9" }],
    ],
  },
  pretzel: {
    label: "Bretzel",
    category: "cafe",
    keywords: "boulangerie alsace snack",
    nodes: [
      ["path", { d: "M12 13c-2 3-6.5 4-8 1.5S4.5 7.5 8 7.5s4 2.5 4 5.5Zm0 0c2 3 6.5 4 8 1.5S19.5 7.5 16 7.5s-4 2.5-4 5.5Z" }],
      ["path", { d: "M12 13 8.5 19M12 13l3.5 6" }],
    ],
  },
  // Snack et boissons
  wrap: {
    label: "Wrap",
    category: "food",
    keywords: "snack tortilla burrito",
    nodes: [
      ["path", { d: "M4 15 15 4a3.5 3.5 0 0 1 5 5L9 20a3.5 3.5 0 0 1-5-5Z" }],
      ["path", { d: "M15 4c0 2.5 2.5 5 5 5" }],
      ["path", { d: "M8 12l4 4M11 9l4 4" }],
    ],
  },
  "soda-can": {
    label: "Canette",
    category: "drinks",
    keywords: "soda boisson fraîche snack",
    nodes: [
      ["path", { d: "M7 5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Z" }],
      ["path", { d: "M7 7h10M7 17h10" }],
      ["path", { d: "M10.5 5h3" }],
    ],
  },
  smoothie: {
    label: "Smoothie",
    category: "drinks",
    keywords: "bar à jus milkshake fruit",
    nodes: [
      ["path", { d: "M6 9a6 4 0 0 1 12 0M5 9h14" }],
      ["path", { d: "M6.5 9l1.3 11.3A2 2 0 0 0 9.8 22h4.4a2 2 0 0 0 2-1.7L17.5 9" }],
      ["path", { d: "M12 9l2-7h3" }],
    ],
  },
  // Fleuriste
  bouquet: {
    label: "Bouquet",
    category: "home",
    keywords: "fleuriste fleurs cadeau",
    nodes: [
      ["path", { d: "M8 13h8l-4 9Z" }],
      ["path", { d: "M12 13V9M10 13 8 10.5M14 13l2-2.5" }],
      ["circle", { cx: "12", cy: "6", r: "3" }],
      ["circle", { cx: "6.5", cy: "8.5", r: "2.5" }],
      ["circle", { cx: "17.5", cy: "8.5", r: "2.5" }],
    ],
  },
  "potted-plant": {
    label: "Plante en pot",
    category: "home",
    keywords: "fleuriste jardinerie déco",
    nodes: [
      ["path", { d: "M7 15h10l-1.5 6.2a1 1 0 0 1-1 .8h-5a1 1 0 0 1-1-.8Z" }],
      ["path", { d: "M12 15V7" }],
      ["path", { d: "M12 11C9 11 6.5 9 6.5 6c3 0 5.5 2 5.5 5Z" }],
      ["path", { d: "M12 8.5C12 5.5 14.5 3 17.5 3c0 3-2.5 5.5-5.5 5.5Z" }],
    ],
  },
} as const satisfies Record<string, Icon>;
