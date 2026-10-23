// Catalogue des métiers pour l'assistant de l'éditeur : domaine, puis spécialité. Chaque spécialité
// propose ses icônes simples (la première sert aux thèmes générés), ses tampons illustrés, sa photo
// de bannière, ses modèles, une couleur de marque typique, une forme de tampon et son décor détouré.
import type { StampIconId } from "./icons";
import type { BannerDecorId, BannerLibraryId, StampArtValue } from "./library";
import type { ShapeId } from "./shapes";

export type Specialty = {
  id: string;
  label: string;
  keywords: string;
  icons: [StampIconId, ...StampIconId[]];
  art: StampArtValue[];
  photo: BannerLibraryId | null;
  templates: string[]; // identifiants de CARD_TEMPLATES (vérifiés par les tests)
  color: string;
  shape: ShapeId;
  decor: BannerDecorId | null; // décor du thème « Décor » (photos de produits ou illustrations)
};

export type Sector = { id: string; label: string; specialties: Specialty[] };

type Row = [id: string, label: string, keywords: string, icons: Specialty["icons"], art: StampArtValue[], photo: BannerLibraryId | null, templates: string[], color: string, shape: ShapeId];

// Décor détouré de chaque spécialité qui en a un.
const DECORS: Record<string, BannerDecorId> = {
  pizzeria: "photo-pizza",
  japonais: "photo-sushi",
  asiatique: "photo-sushi",
  burger: "photo-burger",
  kebab: "photo-streetfood",
  tacos: "photo-streetfood",
  poulet: "snack",
  "street-food": "photo-streetfood",
  healthy: "agrumes",
  boulangerie: "photo-boulangerie",
  patisserie: "photo-patisserie",
  chocolaterie: "douceurs",
  glacier: "douceurs",
  confiserie: "douceurs",
  creperie: "photo-cafe",
  cafe: "photo-cafe",
  the: "fleurs",
  jus: "photo-jus",
  barbier: "photo-barbier",
  coiffure: "barbier",
  onglerie: "photo-beaute",
  institut: "photo-beaute",
  maquillage: "photo-beaute",
  spa: "feuillage",
  primeur: "photo-epicerie",
  epicerie: "photo-epicerie",
  bio: "photo-epicerie",
  fleuriste: "photo-fleurs",
  jouets: "fete",
  jeux: "fete",
  hotel: "feuillage",
};

const specialties = (rows: Row[]): Specialty[] =>
  rows.map(([id, label, keywords, icons, art, photo, templates, color, shape]) => ({ id, label, keywords, icons, art, photo, templates, color, shape, decor: DECORS[id] ?? null }));

export const SECTORS: Sector[] = [
  {
    id: "restauration",
    label: "Restauration",
    specialties: specialties([
      ["pizzeria", "Pizzeria", "pizza italien", ["pizza", "chef-hat", "flame", "utensils-crossed"], ["art:pizza"], "pizzeria", ["pizzeria", "pizza-vichy"], "#B71C1C", "circle"],
      ["japonais", "Sushi et japonais", "sushi maki japonais", ["sushi", "fish", "ramen", "utensils-crossed"], ["art:sushi", "art:ramen"], "sushi", ["sushi", "ramen"], "#1E63B6", "circle"],
      ["asiatique", "Cuisine asiatique", "wok ramen thaï vietnamien chinois", ["ramen", "soup", "flame", "utensils"], ["art:ramen"], "sushi", ["ramen"], "#C62828", "circle"],
      ["burger", "Burger", "burger snack fast-food", ["burger", "fries", "beef", "cup-soda", "soda-can"], ["art:burger", "art:frites", "art:canette"], "snack", ["snack", "snack-pop"], "#1B1B1B", "rounded"],
      ["kebab", "Kebab", "kebab grec doner snack", ["kebab", "sandwich", "fries", "flame", "wrap"], ["art:kebab", "art:frites", "art:wrap"], "snack", ["snack", "wrap-street"], "#8B1E1E", "rounded"],
      ["tacos", "Tacos", "tacos mexicain street food", ["taco", "flame", "fries"], ["art:tacos"], "streetfood", ["tacos"], "#0E3B2E", "circle"],
      ["poulet", "Poulet frit", "fried chicken poulet", ["drumstick", "fries", "flame", "cup-soda"], ["art:poulet", "art:nuggets"], "snack", ["poulet", "snack-pop"], "#B3261E", "squircle"],
      ["street-food", "Hot-dog et street food", "hot-dog food truck", ["hot-dog", "fries", "cup-soda"], ["art:hotdog", "art:sandwich"], "streetfood", ["tacos", "snack", "snack-pop"], "#C62828", "rounded"],
      ["healthy", "Healthy et poké", "poké salade bowl healthy", ["salad", "leafy-green", "vegan", "carrot", "smoothie"], ["art:poke"], "healthy", ["poke", "agrumes"], "#2E7D32", "squircle"],
      ["restaurant", "Restaurant traditionnel", "restaurant brasserie bistrot", ["utensils", "chef-hat", "wine", "hand-platter"], [], null, ["signature", "ivoire"], "#5A1426", "circle"],
      ["traiteur", "Traiteur", "traiteur plats à emporter", ["cooking-pot", "chef-hat", "hand-platter", "utensils"], [], null, ["ivoire"], "#3E2723", "circle"],
    ]),
  },
  {
    id: "douceurs",
    label: "Boulangerie et douceurs",
    specialties: specialties([
      ["boulangerie", "Boulangerie", "pain viennoiserie", ["croissant", "baguette", "wheat", "cake-slice", "bread", "pretzel"], ["art:croissant", "art:baguette", "art:pain"], "boulangerie", ["boulangerie", "fournil"], "#8D5524", "scallop"],
      ["patisserie", "Pâtisserie", "gâteaux pâtisserie fine", ["cake-slice", "cupcake", "cake", "dessert", "muffin"], ["art:gateau", "art:macaron", "art:cupcake"], "patisserie", ["patisserie", "cupcakes"], "#A8435F", "scallop"],
      ["chocolaterie", "Chocolaterie", "chocolats pralines", ["candy", "gift", "heart", "bean"], ["art:chocolat"], "chocolaterie", ["chocolaterie"], "#4E2A1E", "rounded"],
      ["glacier", "Glacier", "glaces sorbets", ["ice-cream-cone", "ice-cream-bowl", "popsicle"], ["art:glace"], "glacier", ["glacier", "cornet"], "#AD1457", "scallop"],
      ["creperie", "Crêperie", "crêpes galettes gaufres", ["egg", "wheat", "cherry", "coffee"], ["art:crepe", "art:gaufre"], "creperie", ["creperie"], "#B26A00", "circle"],
      ["confiserie", "Confiserie, goûter", "bonbons cookies donuts", ["candy", "lollipop", "candy-cane", "gift"], ["art:donut", "art:cookie"], null, ["gouter", "bonbons"], "#D63A7A", "blob"],
    ]),
  },
  {
    id: "cafes",
    label: "Cafés et bars",
    specialties: specialties([
      ["cafe", "Café, coffee shop", "café expresso brunch", ["coffee", "bean", "croissant", "cup-soda", "takeaway-cup", "moka-pot", "espresso-machine"], ["art:cafe", "art:gobelet", "art:grains"], "cafe", ["cafe", "torrefacteur", "tasse", "a-emporter"], "#3E2723", "circle"],
      ["the", "Salon de thé", "thé infusion", ["teapot", "leaf", "cake-slice", "flower"], ["art:the"], "patisserie", ["salon-the"], "#1F4D3A", "arch"],
      ["bubble-tea", "Bubble tea", "thé perles boissons", ["bubble-tea", "cup-soda", "sparkle"], ["art:bubble-tea"], null, ["bubble-tea"], "#6D28D9", "bubble"],
      ["jus", "Bar à jus", "jus smoothies fruits", ["citrus", "apple", "leafy-green", "glass-water", "smoothie"], ["art:jus", "art:smoothie"], "primeur", ["bar-jus", "smoothie-bar", "agrumes"], "#1B4332", "circle"],
      ["cocktail", "Bar à cocktails", "bar lounge soirée", ["martini", "moon-star", "music", "sparkles"], ["art:cocktail"], "bar", ["bar"], "#140F1F", "circle"],
      ["brasserie", "Brasserie, pub", "bières pub", ["beer", "utensils", "music"], ["art:biere"], "bois", ["brasserie"], "#3B2412", "circle"],
      ["cave", "Cave et bar à vin", "vins caviste", ["wine-bottle", "wine", "grape", "amphora"], ["art:vin"], "cave", ["cave"], "#4A0E1F", "circle"],
    ]),
  },
  {
    id: "beaute",
    label: "Beauté et bien-être",
    specialties: specialties([
      ["barbier", "Barbier", "barbe rasage coiffure homme", ["razor", "scissors", "comb", "mustache", "barber-pole", "hair-clipper", "shaving-brush", "beard"], ["art:barbier", "art:rasoir", "art:moustache", "art:blaireau", "art:tondeuse", "art:enseigne"], "barbier", ["barbier", "barbier-vintage", "gentleman", "ciseaux", "barber-shop"], "#111111", "rosette"],
      ["coiffure", "Salon de coiffure", "coiffeur couleur brushing", ["scissors", "hair-dryer", "comb", "brush", "mirror"], ["art:seche-cheveux"], "coiffure", ["coiffure", "studio", "ciseaux"], "#3A2E2A", "squircle"],
      ["onglerie", "Onglerie", "ongles manucure", ["nail-polish", "hand", "sparkles", "paintbrush"], ["art:vernis"], "onglerie", ["onglerie"], "#2B1B2F", "rounded"],
      ["institut", "Institut de beauté", "soins esthétique", ["sparkles", "flower", "droplet", "eye", "perfume"], ["art:soin", "art:parfum"], "beaute", ["beaute", "studio", "parfumerie"], "#B0154F", "circle"],
      ["maquillage", "Maquillage, cils", "make-up cils sourcils", ["lipstick", "eye", "brush", "sparkle", "eyelash", "mirror"], ["art:rouge", "art:parfum"], "marbre", ["maquillage"], "#1C1C1C", "heart"],
      ["spa", "Spa et massage", "massage hammam", ["lotus", "stones", "droplets", "leaf"], ["art:lotus"], "spa", ["spa"], "#5E6E52", "blob"],
      ["yoga", "Yoga, pilates", "yoga pilates méditation", ["lotus", "person-standing", "leaf", "sun"], ["art:lotus"], "spa", ["spa", "sauge"], "#5E6E52", "circle"],
      ["tatouage", "Tatouage, piercing", "tattoo piercing", ["feather", "palette", "flame", "sparkle"], [], null, ["signature", "neon"], "#111111", "rounded"],
    ]),
  },
  {
    id: "sante",
    label: "Santé",
    specialties: specialties([
      ["pharmacie", "Pharmacie", "pharmacie parapharmacie", ["cross", "pill", "mortar-pestle", "heart-pulse"], [], null, ["cabinet", "gelule"], "#0E7C3A", "circle"],
      ["opticien", "Opticien", "lunettes vue lentilles", ["glasses", "eye", "sparkle"], ["art:lunettes"], null, ["opticien"], "#0F172A", "circle"],
      ["dentiste", "Cabinet dentaire", "dentiste sourire", ["tooth", "smile", "sparkle", "shield-check"], ["art:dent"], null, ["dentiste", "cabinet"], "#0E7490", "squircle"],
      ["kine", "Kiné, ostéo", "kinésithérapeute ostéopathe", ["hand-helping", "activity", "person-standing", "bone"], [], "spa", ["cabinet"], "#155E75", "circle"],
      ["audition", "Audioprothésiste", "audition appareils", ["ear", "headphones", "heart-pulse"], [], null, ["cabinet"], "#1E3A8A", "circle"],
      ["veterinaire", "Vétérinaire", "vétérinaire animaux", ["paw-print", "stethoscope", "dog", "cat"], ["art:patte"], "animalerie", ["animalerie", "patte"], "#0F766E", "circle"],
    ]),
  },
  {
    id: "alimentation",
    label: "Commerces de bouche",
    specialties: specialties([
      ["boucherie", "Boucherie, charcuterie", "viande traiteur", ["beef", "ham", "drumstick", "flame"], ["art:viande"], "boucherie", ["boucherie"], "#7F1D1D", "shield"],
      ["poissonnerie", "Poissonnerie", "poissons fruits de mer", ["fish", "fish-symbol", "shell", "anchor"], ["art:poisson"], "poissonnerie", ["poissonnerie"], "#0C4A6E", "circle"],
      ["fromagerie", "Fromagerie", "fromages crèmerie", ["cheese", "milk", "wine", "grape"], ["art:fromage"], "fromagerie", ["fromagerie"], "#8A6508", "circle"],
      ["primeur", "Primeur", "fruits légumes", ["carrot", "apple", "cherry", "leafy-green"], [], "primeur", ["primeur"], "#2E7D32", "circle"],
      ["epicerie", "Épicerie fine", "épicerie produits fins", ["shopping-basket", "amphora", "wheat", "scale"], [], "bois", ["ivoire", "atelier"], "#5C3D2E", "rounded"],
      ["bio", "Bio et vrac", "bio vrac zéro déchet", ["sprout", "leafy-green", "scale", "vegan"], [], "primeur", ["sauge"], "#4F6B5A", "leaf"],
    ]),
  },
  {
    id: "boutiques",
    label: "Boutiques",
    specialties: specialties([
      ["fleuriste", "Fleuriste", "fleurs bouquets", ["flower", "flower-2", "sprout", "gift", "bouquet", "potted-plant"], ["art:tulipe", "art:bouquet", "art:plante"], "fleuriste", ["fleuriste", "marguerite"], "#B93A62", "scallop"],
      ["librairie", "Librairie, papeterie", "livres papeterie", ["book-open", "book", "library", "newspaper"], ["art:livre"], "librairie", ["librairie"], "#2E3A59", "ticket"],
      ["bijouterie", "Bijouterie, horlogerie", "bijoux montres", ["gem", "watch", "crown", "sparkles"], ["art:diamant", "art:couronne"], "marbre", ["bijouterie", "royal"], "#0B0B0F", "diamond"],
      ["mode", "Prêt-à-porter", "vêtements mode boutique", ["shirt", "shopping-bag", "tag", "sparkle"], [], "boutique", ["studio", "minimal", "etiquette"], "#2D2424", "squircle"],
      ["chaussures", "Chaussures", "chaussures baskets", ["shoe", "footprints", "shopping-bag"], [], "boutique", ["minimal", "etiquette"], "#1F2937", "rounded"],
      ["deco", "Déco, concept store", "décoration cadeaux", ["lamp", "sofa", "sparkles", "gift", "potted-plant"], ["art:plante"], "terrazzo", ["terrazzo"], "#B5532F", "blob"],
      ["animalerie", "Animalerie, toilettage", "animaux toilettage", ["paw-print", "dog", "cat", "bone"], ["art:patte"], "animalerie", ["animalerie", "patte"], "#B55D00", "circle"],
      ["jouets", "Jouets et jeux", "jouets jeux enfants", ["puzzle", "dice-5", "gamepad-2", "party-popper"], [], "confettis", ["fete", "confettis"], "#3D2C8D", "burst"],
    ]),
  },
  {
    id: "services",
    label: "Services",
    specialties: specialties([
      ["pressing", "Pressing, laverie", "pressing laverie blanchisserie", ["shirt", "washing-machine", "droplets", "sparkle"], [], "pressing", ["pressing"], "#0369A1", "circle"],
      ["cordonnerie", "Cordonnerie, clés", "cordonnier clés serrurier", ["shoe", "key", "key-round", "hammer"], [], "bois", ["atelier"], "#2E2A26", "postage"],
      ["couture", "Retouche, couture", "retouches couture mercerie", ["spool", "scissors", "ruler", "shirt"], [], null, ["ivoire"], "#7A3E65", "circle"],
      ["telephonie", "Réparation téléphone", "téléphone informatique réparation", ["smartphone", "laptop", "plug-zap", "wrench"], [], null, ["graphite"], "#1F2937", "squircle"],
      ["imprimerie", "Imprimerie, photo", "impression photo copies", ["printer", "camera", "palette", "package"], [], null, ["graphite"], "#0F2747", "rounded"],
    ]),
  },
  {
    id: "auto",
    label: "Auto et mobilité",
    specialties: specialties([
      ["garage", "Garage", "garage mécanique entretien", ["wrench", "cog", "car-front", "gauge"], ["art:voiture"], "garage", ["garage", "engrenage"], "#1F2937", "hexagon"],
      ["lavage", "Lavage auto", "lavage auto détailing", ["car-wash", "droplets", "sparkles", "car"], ["art:voiture"], "lavage", ["lavage"], "#0D47A1", "shield"],
      ["auto-ecole", "Auto-école", "auto-école permis conduite", ["steering-wheel", "car-front", "circle-parking", "map-pin"], [], null, ["corporate"], "#B45309", "circle"],
      ["velo", "Vélo", "vélo cycles réparation", ["bike", "wrench", "map", "mountain"], [], null, ["sauge"], "#166534", "circle"],
      ["taxi", "Taxi, VTC", "taxi vtc chauffeur", ["car-front", "navigation", "map-pin", "luggage"], [], null, ["signature"], "#111111", "rounded"],
    ]),
  },
  {
    id: "loisirs",
    label: "Sport et loisirs",
    specialties: specialties([
      ["salle", "Salle de sport", "fitness musculation", ["dumbbell", "biceps-flexed", "activity", "timer"], ["art:haltere"], "sport", ["sport"], "#0D0D0D", "hexagon"],
      ["danse", "Danse, musique", "danse musique cours", ["music", "headphones", "mic", "guitar"], [], "neon", ["neon"], "#12002B", "star"],
      ["jeux", "Jeux, escape game", "escape game bowling jeux", ["puzzle", "dice-5", "trophy", "ticket"], [], "neon", ["neon", "fete"], "#3A1C71", "burst"],
      ["cinema", "Cinéma, spectacle", "cinéma théâtre spectacle", ["clapperboard", "film", "popcorn", "ticket"], [], null, ["signature"], "#7A1F2B", "ticket"],
      ["hotel", "Hôtel, gîte", "hôtel chambre d'hôtes gîte", ["hotel", "bed", "luggage", "tree-palm"], [], "tropical", ["tropical", "marine-or"], "#0B3D2E", "rounded"],
    ]),
  },
];

export function findSpecialty(id: string | null): { sector: Sector; specialty: Specialty } | null {
  for (const sector of SECTORS) {
    const specialty = sector.specialties.find((s) => s.id === id);
    if (specialty) return { sector, specialty };
  }
  return null;
}
