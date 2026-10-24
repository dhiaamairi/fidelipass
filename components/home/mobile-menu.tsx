"use client";

// Menu de l'accueil sur téléphone et tablette : un bouton qui déplie les liens des sections.
// Il se referme au choix d'un lien, avec Échap ou en touchant à côté.
import Link from "next/link";
import { useEffect, useRef } from "react";
import { MenuIcon, XMarkIcon } from "@/components/icons";
import { PRESSABLE } from "@/components/ui";

export function MobileMenu({
  links,
  labels,
}: {
  links: { href: string; label: string }[];
  labels: { menu: string; sections: string; merchantArea: string };
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => menu.current?.removeAttribute("open");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    const onPointer = (event: PointerEvent) => {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  return (
    <details ref={menu} className="group relative lg:hidden">
      <summary
        aria-label={labels.menu}
        className={`flex size-10 cursor-pointer list-none items-center justify-center rounded-[10px] text-ink hover:bg-fill [&::-webkit-details-marker]:hidden ${PRESSABLE}`}
      >
        <MenuIcon className="size-6 group-open:hidden" />
        <XMarkIcon className="hidden size-6 group-open:block" />
      </summary>
      <nav
        aria-label={labels.sections}
        className="animate-fade-up absolute top-12 right-0 flex w-64 flex-col rounded-2xl bg-surface p-2 shadow-[var(--elevation-raised)] ring-1 ring-line"
      >
        {links.map((link) => (
          <a key={link.href} href={link.href} onClick={close} className="rounded-xl px-3 py-2.5 text-[15px] font-medium text-ink hover:bg-fill">
            {link.label}
          </a>
        ))}
        <Link href="/dashboard" onClick={close} className="mt-1 rounded-xl bg-ink px-3 py-2.5 text-center text-[15px] font-semibold text-surface">
          {labels.merchantArea}
        </Link>
      </nav>
    </details>
  );
}
