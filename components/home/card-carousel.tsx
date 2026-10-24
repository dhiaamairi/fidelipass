"use client";

// Carrousel horizontal des modèles de carte : défilement au doigt ou à la molette, avec des
// flèches qui avancent d'une carte. La rangée déborde à droite de la colonne de texte.
import { Children, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/icons";
import { PRESSABLE } from "@/components/ui";

export function CardCarousel({
  label,
  roleDescription,
  previous,
  next,
  children,
}: {
  label: string;
  roleDescription: string;
  previous: string;
  next: string;
  children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => setEdges({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  function move(direction: 1 | -1) {
    const el = track.current;
    const item = el?.firstElementChild;
    if (!el || !(item instanceof HTMLElement)) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * (item.offsetWidth + gap), behavior: smooth ? "smooth" : "auto" });
  }

  const arrow = `flex size-12 items-center justify-center rounded-full bg-surface text-ink shadow-[var(--elevation-card)] ring-1 ring-line disabled:opacity-35 ${PRESSABLE}`;

  return (
    <div role="region" aria-roledescription={roleDescription} aria-label={label}>
      <div
        ref={track}
        className="flex snap-x snap-mandatory gap-6 overflow-x-auto px-[max(1rem,calc((100vw-72rem)/2+1.5rem))] pt-2 pb-6 [scrollbar-width:none] scroll-px-[max(1rem,calc((100vw-72rem)/2+1.5rem))] [&::-webkit-scrollbar]:hidden"
      >
        {Children.map(children, (child) => (
          <div className="w-[248px] shrink-0 snap-start sm:w-[272px]">{child}</div>
        ))}
      </div>
      <div className="mx-auto flex w-full max-w-6xl justify-end gap-3 px-4 sm:px-6">
        <button type="button" className={arrow} onClick={() => move(-1)} disabled={edges.start} aria-label={previous}>
          <ArrowLeftIcon />
        </button>
        <button type="button" className={arrow} onClick={() => move(1)} disabled={edges.end} aria-label={next}>
          <ArrowRightIcon />
        </button>
      </div>
    </div>
  );
}
