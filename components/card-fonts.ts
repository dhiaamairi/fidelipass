// Polices de la carte web, servies par FidéliPass (next/font/local, fichiers dans components/fonts,
// licences dans components/fonts/OFL.txt). Pas de préchargement : seule la police choisie par le
// commerce est téléchargée, au moment où sa carte s'affiche.
import localFont from "next/font/local";
import type { FontId } from "@/lib/card-design/fonts";

const modern = localFont({ src: "./fonts/montserrat.woff2", weight: "100 900", display: "swap", preload: false });
const rounded = localFont({ src: "./fonts/nunito.woff2", weight: "200 1000", display: "swap", preload: false });
const elegant = localFont({ src: "./fonts/playfair.woff2", weight: "400 900", display: "swap", preload: false });
const classic = localFont({ src: "./fonts/lora.woff2", weight: "400 700", display: "swap", preload: false });
const poster = localFont({ src: "./fonts/oswald.woff2", weight: "200 700", display: "swap", preload: false });
const handwritten = localFont({ src: "./fonts/caveat.woff2", weight: "400 700", display: "swap", preload: false });
const typewriter = localFont({
  src: [
    { path: "./fonts/courier-prime-400.woff2", weight: "400" },
    { path: "./fonts/courier-prime-700.woff2", weight: "700" },
  ],
  display: "swap",
  preload: false,
});
const script = localFont({ src: "./fonts/pacifico.woff2", weight: "400", display: "swap", preload: false });

// « system » : la police de l'application (aucune classe à ajouter).
export const CARD_FONT_CLASS: Record<FontId, string> = {
  system: "",
  modern: modern.className,
  rounded: rounded.className,
  elegant: elegant.className,
  classic: classic.className,
  poster: poster.className,
  handwritten: handwritten.className,
  typewriter: typewriter.className,
  script: script.className,
};
