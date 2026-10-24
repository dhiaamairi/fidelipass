"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  createSpringAnimator,
  createVelocityTracker,
  prefersReducedMotion,
  project,
  rubberband,
  SPRINGS,
  type SpringAnimator,
} from "@/lib/client/spring";
import { useT } from "@/lib/i18n/client";
import { XMarkIcon } from "./icons";
import { IconButton } from "./ui";

export type SheetControls = {
  // Ferme la feuille (elle redescend), puis prévient le parent par onClosed.
  close: () => void;
  // À étaler sur la zone que l'on peut tirer (en-tête) : glisser vers le bas pour fermer.
  dragHandleProps: {
    onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: PointerEvent<HTMLElement>) => void;
    onPointerUp: (event: PointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
    style: { touchAction: "none" };
  };
};

type Drag = {
  pointerId: number;
  originY: number;
  originValue: number;
  dragging: boolean;
  tracker: ReturnType<typeof createVelocityTracker>;
};

const SheetContext = createContext<SheetControls | null>(null);

// Dans le contenu d'une feuille : fermer, ou rendre une zone « tirable ».
export function useSheet(): SheetControls {
  const controls = useContext(SheetContext);
  if (!controls) throw new Error("useSheet hors d'une feuille");
  return controls;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Feuille qui monte du bas de l'écran (tâche modale, avec voile). Elle suit le doigt 1:1, résiste
// si on la tire vers le haut, se ferme si l'élan projeté l'emmène au-delà de la moitié, et peut
// être rattrapée en plein mouvement. Elle redescend par là où elle est arrivée.
export function Sheet({ label, onClosed, children }: { label: string; onClosed: () => void; children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const springRef = useRef<SpringAnimator | null>(null);
  const heightRef = useRef(1);
  const dragRef = useRef<Drag | null>(null);
  const closingRef = useRef(false);
  const finishedRef = useRef(false);
  const onClosedRef = useRef(onClosed);

  useEffect(() => {
    onClosedRef.current = onClosed;
  }, [onClosed]);

  function finish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    springRef.current?.stop();
    onClosedRef.current();
  }

  function apply(y: number) {
    const panel = panelRef.current;
    const scrim = scrimRef.current;
    if (panel) panel.style.transform = `translate3d(0, ${y}px, 0)`;
    if (scrim) scrim.style.opacity = String(Math.min(1, Math.max(0, 1 - y / heightRef.current)));
    // Entièrement sortie : inutile d'attendre la fin du ressort hors de l'écran.
    if (closingRef.current && y >= heightRef.current) finish();
  }

  function fade(visible: boolean) {
    for (const element of [panelRef.current, scrimRef.current]) {
      if (!element) continue;
      element.style.transition = "opacity 200ms ease-out";
      element.style.opacity = visible ? "1" : "0";
    }
  }

  function close(velocity = 0) {
    const spring = springRef.current;
    const panel = panelRef.current;
    if (closingRef.current || !spring || !panel) return;
    closingRef.current = true;
    heightRef.current = panel.offsetHeight;
    if (prefersReducedMotion()) {
      fade(false);
      window.setTimeout(finish, 200);
      return;
    }
    spring.to(heightRef.current + 40, { velocity, config: SPRINGS.dismiss, onRest: finish });
  }

  // Arrivée : depuis le bas, ressort critique (pas de rebond : rien n'a été lancé).
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    heightRef.current = panel.offsetHeight;
    const spring = createSpringAnimator(heightRef.current, apply);
    springRef.current = spring;
    if (prefersReducedMotion()) {
      for (const element of [panel, scrimRef.current]) if (element) element.style.opacity = "0";
      spring.set(0);
      requestAnimationFrame(() => fade(true));
    } else {
      spring.set(heightRef.current);
      spring.to(0);
    }
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Un champ du contenu a pu prendre le focus (autoFocus) : on ne le lui retire pas.
    if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    // Échap ferme la feuille, même si le focus l'a quittée (contenu remplacé).
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onEscape);
    const overflow = document.body.style.getPropertyValue("overflow");
    document.body.style.setProperty("overflow", "hidden"); // la page ne défile pas sous la feuille
    return () => {
      spring.stop();
      window.removeEventListener("keydown", onEscape);
      document.body.style.setProperty("overflow", overflow);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
    // apply ne lit que des refs : la feuille est montée une seule fois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab" || !panelRef.current) return;
    // Le focus reste dans la feuille tant qu'elle est ouverte.
    const focusables = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = focusables[0];
    const last = focusables.at(-1);
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    const spring = springRef.current;
    if (event.button !== 0 || !spring || finishedRef.current) return;
    // Saisie en plein mouvement : on part de la position affichée, et une fermeture en cours
    // est annulée (la feuille suit le doigt au lieu de finir de se fermer).
    spring.stop();
    closingRef.current = false;
    heightRef.current = panelRef.current?.offsetHeight ?? heightRef.current;
    const tracker = createVelocityTracker();
    tracker.add(event.clientY, event.timeStamp);
    dragRef.current = { pointerId: event.pointerId, originY: event.clientY, originValue: spring.value, dragging: false, tracker };
    // Capture dès l'appui : le doigt peut sortir de l'en-tête, la feuille le suit quand même.
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.dragging) {
      // Petit seuil avant de s'engager ; ensuite la feuille reste collée au doigt, au point exact
      // où il l'a saisie (pas de décalage).
      if (Math.abs(event.clientY - drag.originY) < 8) return;
      drag.dragging = true;
    }
    const raw = drag.originValue + (event.clientY - drag.originY);
    springRef.current?.set(raw < 0 ? rubberband(raw, heightRef.current) : raw);
    drag.tracker.add(event.clientY, event.timeStamp);
  }

  function release(event: PointerEvent<HTMLElement>, cancelled: boolean) {
    const drag = dragRef.current;
    const spring = springRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !spring) return;
    dragRef.current = null;
    if (!drag.dragging && spring.value === 0) return; // simple appui sur l'en-tête
    const velocity = cancelled ? 0 : drag.tracker.velocity(event.timeStamp);
    // Décision sur la position projetée par l'élan (le sens du geste compte, pas seulement où
    // le doigt s'est arrêté), puis la vitesse du doigt est transmise au ressort.
    if (!cancelled && spring.value + project(velocity) > heightRef.current / 2) {
      close(velocity);
    } else {
      spring.to(0, { velocity, config: Math.abs(velocity) > 300 ? SPRINGS.momentum : SPRINGS.default });
    }
  }

  const controls: SheetControls = {
    close: () => close(),
    dragHandleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (event) => release(event, false),
      onPointerCancel: (event) => release(event, true),
      style: { touchAction: "none" },
    },
  };

  return (
    <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
      <div ref={scrimRef} aria-hidden className="absolute inset-0 bg-black/40" style={{ opacity: 0 }} onClick={() => close()} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-[28px] bg-surface pb-[env(safe-area-inset-bottom)] text-ink shadow-[var(--elevation-sheet)] outline-none will-change-transform"
        style={{ transform: "translate3d(0, 100%, 0)" }}
      >
        <div {...controls.dragHandleProps} className="flex shrink-0 cursor-grab justify-center pt-2 pb-1 select-none active:cursor-grabbing">
          <span aria-hidden className="h-1.5 w-10 rounded-full bg-fill-strong" />
        </div>
        <SheetContext value={controls}>{children}</SheetContext>
      </div>
    </div>
  );
}

// En-tête standard d'une feuille : on peut le tirer vers le bas, et la croix ferme.
export function SheetHeader({ title, subtitle, trailing }: { title: ReactNode; subtitle?: ReactNode; trailing?: ReactNode }) {
  const { close, dragHandleProps } = useSheet();
  const t = useT("common");
  return (
    <div {...dragHandleProps} className="flex shrink-0 cursor-grab items-start gap-3 px-5 pt-1 pb-3 select-none active:cursor-grabbing">
      <div className="min-w-0 flex-1">
        <h2 className="line-clamp-2 text-xl font-bold sm:text-2xl">{title}</h2>
        {subtitle && <div className="mt-0.5 text-sm text-muted">{subtitle}</div>}
      </div>
      {trailing}
      <IconButton label={t("site.close")} onPointerDown={(event) => event.stopPropagation()} onClick={close}>
        <XMarkIcon className="size-4" strokeWidth={2.5} />
      </IconButton>
    </div>
  );
}
