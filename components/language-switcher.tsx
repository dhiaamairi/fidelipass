"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { CheckIcon, ChevronDownIcon, GlobeIcon } from "./icons";
import { PRESSABLE, Spinner } from "./ui";
import { switchLocale, useLocale, useT } from "@/lib/i18n/client";
import { INTL_LOCALES, LOCALE_NAMES, LOCALES, type Locale } from "@/lib/i18n/config";

// Allure du bouton selon l'endroit :
//   - pill : pied de page, écrans publics (globe, langue, chevron) ;
//   - row : menu latéral du tableau de bord, même gabarit que les autres liens ;
//   - compact : en-tête mobile (globe et code « FR ») ;
//   - dark : pied de page sombre de l'accueil.
type Variant = "pill" | "row" | "compact" | "dark";

const MENU_WIDTH = 240;
const ITEM_HEIGHT = 52;
const GAP = 8;
const MARGIN = 12;

const TRIGGER: Record<Variant, string> = {
  pill: "h-9 gap-1.5 rounded-full px-3 text-sm font-medium text-muted hover:bg-fill hover:text-ink aria-expanded:bg-fill aria-expanded:text-ink",
  row: "h-10 w-full gap-2.5 rounded-xl px-3 text-sm text-muted hover:bg-fill hover:text-ink aria-expanded:bg-fill aria-expanded:text-ink",
  compact: "h-10 gap-1 rounded-full px-2.5 text-sm font-semibold text-muted hover:bg-fill hover:text-ink aria-expanded:bg-fill aria-expanded:text-ink",
  dark: "h-9 gap-1.5 rounded-full px-3 text-sm font-medium text-zinc-300 ring-1 ring-white/15 hover:bg-white/10 hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white",
};

type Position = { left: number; top?: number; bottom?: number };

// Menu placé sous le bouton, ou au-dessus s'il n'y a pas la place (bas du menu latéral, pied de
// page), toujours entièrement dans la fenêtre.
function menuPosition(trigger: DOMRect): Position {
  const height = LOCALES.length * ITEM_HEIGHT + 56;
  const clamp = (value: number, max: number) => Math.min(Math.max(MARGIN, value), Math.max(MARGIN, max));
  const left = clamp(trigger.left + trigger.width / 2 - MENU_WIDTH / 2, window.innerWidth - MENU_WIDTH - MARGIN);
  const below = window.innerHeight - trigger.bottom;
  if (below < height + GAP && trigger.top > below) return { left, bottom: clamp(window.innerHeight - trigger.top + GAP, window.innerHeight - height - MARGIN) };
  return { left, top: clamp(trigger.bottom + GAP, window.innerHeight - height - MARGIN) };
}

// Choix de la langue (mémorisé un an dans le cookie fp_locale). `onSelect` : action avant le
// rechargement, par exemple enregistrer la langue du commerce pour ses emails.
export function LanguageSwitcher({
  className = "",
  variant = "pill",
  onSelect,
}: {
  className?: string;
  variant?: Variant;
  onSelect?: (locale: Locale) => Promise<void>;
}) {
  const locale = useLocale();
  const t = useT("common");
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [pending, setPending] = useState<Locale | null>(null);
  const open = position !== null;
  // Nom de chaque langue dans la langue de la page (« allemand », « German »…), sous son nom d'origine.
  const names = new Intl.DisplayNames([INTL_LOCALES[locale]], { type: "language" });

  function close(focusTrigger = false) {
    setPosition(null);
    if (focusTrigger) trigger.current?.focus();
  }

  function toggle() {
    if (open) return close();
    if (trigger.current) setPosition(menuPosition(trigger.current.getBoundingClientRect()));
  }

  // À l'ouverture : la langue actuelle reçoit le focus, le clavier peut naviguer tout de suite.
  useLayoutEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open]);

  // Clic ailleurs, défilement ou redimensionnement : le menu se referme.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) close();
    };
    const dismiss = () => close();
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [open]);

  async function choose(next: Locale) {
    if (pending) return;
    if (next === locale) return close(true);
    setPending(next);
    try {
      await onSelect?.(next);
    } catch {
      // la préférence du navigateur suffit : l'enregistrement côté serveur sera refait au prochain choix
    }
    switchLocale(next);
  }

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
    const index = items.indexOf(document.activeElement as HTMLElement);
    const focus = (i: number) => items[(i + items.length) % items.length]?.focus();
    if (event.key === "ArrowDown") focus(index + 1);
    else if (event.key === "ArrowUp") focus(index - 1);
    else if (event.key === "Home") focus(0);
    else if (event.key === "End") focus(items.length - 1);
    else if (event.key === "Escape") close(true);
    else if (event.key === "Tab") close();
    else return;
    if (event.key !== "Tab") event.preventDefault();
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={toggle}
        onKeyDown={(event) => {
          if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !open) {
            event.preventDefault();
            toggle();
          }
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t("language.current", { name: LOCALE_NAMES[locale] })}
        className={`inline-flex shrink-0 items-center outline-none focus-visible:ring-2 focus-visible:ring-brand ${PRESSABLE} ${TRIGGER[variant]} ${className}`}
      >
        <GlobeIcon className={variant === "row" ? "size-5 shrink-0" : "size-4 shrink-0"} />
        <span className={variant === "row" ? "flex-1 text-left" : ""}>{variant === "compact" ? locale.toUpperCase() : LOCALE_NAMES[locale]}</span>
        <ChevronDownIcon className={`size-3.5 shrink-0 opacity-70 transition-transform duration-200 ${open ? "rotate-180" : ""}`} strokeWidth={2.5} />
      </button>
      {open &&
        createPortal(
          <div
            ref={menu}
            id={menuId}
            role="menu"
            aria-label={t("language.label")}
            onKeyDown={onMenuKey}
            style={{ left: position.left, top: position.top, bottom: position.bottom, width: MENU_WIDTH }}
            className={`fixed z-[60] animate-fade-in rounded-2xl bg-surface p-1.5 text-ink shadow-[var(--elevation-raised)] ring-1 ring-line ${
              position.bottom === undefined ? "origin-top" : "origin-bottom"
            }`}
          >
            <p className="flex items-center gap-2 px-3 pt-2 pb-2 text-xs font-semibold tracking-wide text-muted uppercase">
              <GlobeIcon className="size-3.5" />
              {t("language.label")}
            </p>
            {LOCALES.map((code) => {
              const current = code === locale;
              return (
                <button
                  key={code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={current}
                  lang={code}
                  tabIndex={-1}
                  disabled={pending !== null}
                  onClick={() => void choose(code)}
                  className={`flex h-[52px] w-full items-center gap-3 rounded-xl px-2.5 text-left outline-none transition-colors duration-150 hover:bg-fill focus-visible:bg-fill disabled:cursor-wait ${
                    current ? "bg-brand-soft hover:bg-brand-soft focus-visible:bg-brand-soft" : ""
                  }`}
                >
                  <span
                    aria-hidden
                    className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-[0.6875rem] font-bold tracking-wide ${
                      current ? "bg-brand text-on-brand" : "bg-fill text-muted"
                    }`}
                  >
                    {code.toUpperCase()}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className={`truncate text-[0.9375rem] ${current ? "font-semibold text-brand" : "font-medium"}`}>{LOCALE_NAMES[code]}</span>
                    {code !== locale && <span className="truncate text-xs text-muted">{names.of(code)}</span>}
                  </span>
                  {pending === code ? (
                    <Spinner className="text-muted" />
                  ) : (
                    current && <CheckIcon className="size-5 shrink-0 text-brand" strokeWidth={2.5} />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
