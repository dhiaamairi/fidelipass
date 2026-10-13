// Bandeau de cartes qui défile tout seul (deux rangées en sens opposés), sous la grande carte noire
// de l'accueil. Chaque rangée est écrite deux fois : quand la première moitié est sortie de
// l'écran, la seconde a pris exactement sa place, et l'animation repart sans à-coup.
// Décoratif (masqué aux lecteurs d'écran) ; se met en pause au survol, et reste immobile avec
// « Réduire les animations » (globals.css).
import { LoyaltyCard } from "@/components/loyalty-card";
import type { CardDesign } from "@/lib/card-design/schema";
import type { MiniCardData } from "./content";

export type MarqueeCard = MiniCardData & { design: CardDesign };

export function CardMarquee({ rows }: { rows: MarqueeCard[][] }) {
  return (
    <div aria-hidden className="marquee flex flex-col gap-4 overflow-hidden py-3 [mask-image:linear-gradient(to_right,transparent,#000_7%,#000_93%,transparent)]">
      {rows.map((row, r) => (
        <div key={r} className={`marquee-track ${r % 2 === 1 ? "marquee-reverse" : ""}`}>
          {[...row, ...row].map((card, i) => (
            // Marge à droite plutôt qu'un écart entre éléments : les deux moitiés ont la même largeur.
            <div key={`${card.template}-${i}`} className="w-[250px] shrink-0 pr-4 sm:w-[276px]">
              <LoyaltyCard
                merchantName={card.merchant}
                design={card.design}
                logoUrl={null}
                bannerUrl={null}
                state={card.state}
                rewardLabel={card.reward}
                firstName={card.firstName}
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
