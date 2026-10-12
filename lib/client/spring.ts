// Physique des éléments que l'on manipule au doigt (feuilles du comptoir), d'après le skill
// apple-design : un ressort part toujours de la valeur affichée et garde la vitesse en cours, donc
// une animation peut être reprise au doigt et inversée à tout instant, sans à-coup.

// Les deux réglages d'Apple plutôt que masse/raideur/frottement.
export type SpringConfig = {
  damping: number; // 1 = critique, aucun dépassement ; < 1 = léger rebond
  response: number; // en secondes, plus petit = plus vif (ce n'est pas une durée fixe)
};

export const SPRINGS = {
  default: { damping: 1, response: 0.35 }, // apparitions, repositionnements
  momentum: { damping: 0.8, response: 0.3 }, // après un geste lancé : léger rebond, mérité
  dismiss: { damping: 1, response: 0.3 },
} as const satisfies Record<string, SpringConfig>;

export type SpringState = { value: number; velocity: number };

// Solution exacte de l'oscillateur amorti : le résultat ne dépend pas de la fréquence d'images.
export function stepSpring(state: SpringState, target: number, config: SpringConfig, dt: number): SpringState {
  if (dt <= 0) return state;
  const omega = (2 * Math.PI) / config.response;
  const zeta = config.damping;
  const y0 = state.value - target;
  const v0 = state.velocity;

  if (zeta < 1) {
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega * dt);
    const b = (v0 + zeta * omega * y0) / wd;
    const cos = Math.cos(wd * dt);
    const sin = Math.sin(wd * dt);
    return {
      value: target + decay * (y0 * cos + b * sin),
      velocity: decay * ((b * wd - zeta * omega * y0) * cos - (y0 * wd + zeta * omega * b) * sin),
    };
  }
  if (zeta === 1) {
    const decay = Math.exp(-omega * dt);
    const c = v0 + omega * y0;
    const y = (y0 + c * dt) * decay;
    return { value: target + y, velocity: c * decay - omega * y };
  }
  const s = Math.sqrt(zeta * zeta - 1);
  const r1 = -omega * (zeta - s);
  const r2 = -omega * (zeta + s);
  const c2 = (v0 - r1 * y0) / (r2 - r1);
  const c1 = y0 - c2;
  const e1 = Math.exp(r1 * dt);
  const e2 = Math.exp(r2 * dt);
  return { value: target + c1 * e1 + c2 * e2, velocity: c1 * r1 * e1 + c2 * r2 * e2 };
}

export function isAtRest(state: SpringState, target: number, precision = 0.5): boolean {
  return Math.abs(state.value - target) < precision && Math.abs(state.velocity) < precision * 10;
}

// Projection de l'élan (fonction des exemples d'Apple) : où l'élément s'arrêterait s'il glissait
// librement. On vise le point d'arrêt le plus proche de cette projection, pas du point de lâcher.
export function project(velocity: number, decelerationRate = 0.998): number {
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

// Résistance progressive au-delà d'une limite : plus on tire, moins l'élément suit.
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  const distance = Math.abs(overshoot);
  return (Math.sign(overshoot) * (distance * dimension * constant)) / (dimension + constant * distance);
}

// Vitesse du doigt (px/s) sur les dernières millisecondes, pour la passer au ressort au lâcher.
export function createVelocityTracker(windowMs = 100) {
  let samples: { position: number; time: number }[] = [];
  return {
    add(position: number, time: number) {
      samples.push({ position, time });
      samples = samples.filter((s) => s.time >= time - windowMs);
    },
    // `now` : instant du lâcher. Un doigt immobile depuis un moment n'a plus de vitesse.
    velocity(now: number): number {
      const recent = samples.filter((s) => s.time >= now - windowMs);
      const first = recent[0];
      const last = recent.at(-1);
      if (!first || !last || last.time === first.time) return 0;
      return ((last.position - first.position) / (last.time - first.time)) * 1000;
    },
    reset() {
      samples = [];
    },
  };
}

export type SpringAnimator = {
  readonly value: number;
  readonly velocity: number;
  readonly animating: boolean;
  // Suivi 1:1 du doigt : coupe l'animation en cours, la vitesse vient du doigt ensuite.
  set(value: number): void;
  // Nouvelle cible depuis la valeur et la vitesse actuelles (interruption sans saut).
  to(target: number, options?: { velocity?: number; config?: SpringConfig; onRest?: () => void }): void;
  stop(): void;
};

export function createSpringAnimator(initial: number, onUpdate: (value: number) => void): SpringAnimator {
  let state: SpringState = { value: initial, velocity: 0 };
  let target = initial;
  let config: SpringConfig = SPRINGS.default;
  let onRest: (() => void) | undefined;
  let frame = 0;
  let last = 0;

  const tick = (now: number) => {
    frame = 0;
    const dt = Math.min((now - last) / 1000, 0.064); // onglet en arrière-plan : pas de saut géant
    last = now;
    state = stepSpring(state, target, config, dt);
    if (isAtRest(state, target)) {
      state = { value: target, velocity: 0 };
      onUpdate(target);
      const done = onRest;
      onRest = undefined;
      done?.();
      return;
    }
    // Image suivante demandée avant de prévenir : un stop() appelé pendant onUpdate l'annule.
    frame = requestAnimationFrame(tick);
    onUpdate(state.value);
  };

  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };

  return {
    get value() {
      return state.value;
    },
    get velocity() {
      return state.velocity;
    },
    get animating() {
      return frame !== 0;
    },
    set(value) {
      stop();
      onRest = undefined;
      state = { value, velocity: 0 };
      target = value;
      onUpdate(value);
    },
    to(nextTarget, options = {}) {
      target = nextTarget;
      if (options.velocity !== undefined) state = { ...state, velocity: options.velocity };
      config = options.config ?? SPRINGS.default;
      onRest = options.onRest;
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },
    stop,
  };
}

// Réglage « Réduire les animations » de l'appareil.
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}
