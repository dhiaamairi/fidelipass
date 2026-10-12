// Physique des gestes : ressorts, projection de l'élan, résistance aux bords, vitesse du doigt.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSpringAnimator, createVelocityTracker, isAtRest, project, rubberband, SPRINGS, stepSpring, type SpringState } from "@/lib/client/spring";

function simulate(config: { damping: number; response: number }, from: SpringState, target: number, seconds: number, fps = 60) {
  const values: number[] = [];
  let state = from;
  for (let i = 0; i < seconds * fps; i++) {
    state = stepSpring(state, target, config, 1 / fps);
    values.push(state.value);
  }
  return { state, values };
}

describe("stepSpring", () => {
  it("ressort critique : atteint la cible sans jamais la dépasser", () => {
    const { state, values } = simulate(SPRINGS.default, { value: 0, velocity: 0 }, 100, 1.5);
    expect(Math.max(...values)).toBeLessThanOrEqual(100);
    expect(isAtRest(state, 100)).toBe(true);
  });

  it("ressort sous-amorti : dépasse la cible puis s'y pose", () => {
    const { state, values } = simulate(SPRINGS.momentum, { value: 0, velocity: 0 }, 100, 2);
    expect(Math.max(...values)).toBeGreaterThan(100);
    expect(isAtRest(state, 100)).toBe(true);
  });

  it("garde la vitesse transmise (passage de relais du doigt)", () => {
    // Lâché à la cible mais lancé vers le bas : continue d'abord dans le sens du geste.
    const next = stepSpring({ value: 0, velocity: 2000 }, 0, SPRINGS.default, 1 / 60);
    expect(next.value).toBeGreaterThan(0);
    expect(next.velocity).toBeLessThan(2000);
  });

  it("ne dépend pas de la fréquence d'images (solution exacte)", () => {
    const at60 = simulate(SPRINGS.momentum, { value: 0, velocity: 500 }, 100, 0.5, 60).state;
    const at120 = simulate(SPRINGS.momentum, { value: 0, velocity: 500 }, 100, 0.5, 120).state;
    const once = stepSpring({ value: 0, velocity: 500 }, 100, SPRINGS.momentum, 0.5);
    expect(at60.value).toBeCloseTo(once.value, 6);
    expect(at120.value).toBeCloseTo(once.value, 6);
  });

  it("ressort suramorti : converge aussi sans dépasser", () => {
    const { state, values } = simulate({ damping: 1.4, response: 0.4 }, { value: 0, velocity: 0 }, 50, 3);
    expect(Math.max(...values)).toBeLessThanOrEqual(50);
    expect(isAtRest(state, 50)).toBe(true);
  });
});

describe("project et rubberband", () => {
  it("projection d'Apple : 1000 px/s → environ 499 px plus loin", () => {
    expect(project(1000)).toBeCloseTo(499, 0);
    expect(project(-1000)).toBeCloseTo(-499, 0);
    expect(project(0)).toBe(0);
  });

  it("résistance progressive, jamais au-delà de la dimension", () => {
    expect(rubberband(0, 400)).toBe(0);
    const small = rubberband(20, 400);
    const big = rubberband(200, 400);
    expect(small).toBeLessThan(20);
    expect(big).toBeGreaterThan(small);
    expect(rubberband(1e9, 400)).toBeLessThan(400);
    expect(rubberband(-50, 400)).toBeCloseTo(-rubberband(50, 400));
  });
});

describe("createVelocityTracker", () => {
  it("mesure la vitesse sur les dernières 100 ms", () => {
    const tracker = createVelocityTracker();
    tracker.add(0, 0);
    tracker.add(10, 10);
    tracker.add(20, 20);
    expect(tracker.velocity(20)).toBeCloseTo(1000);
  });

  it("doigt immobile avant le lâcher : plus de vitesse", () => {
    const tracker = createVelocityTracker();
    tracker.add(0, 0);
    tracker.add(50, 16);
    expect(tracker.velocity(400)).toBe(0);
  });
});

describe("createSpringAnimator", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("anime jusqu'à la cible puis prévient, et se laisse reprendre au doigt", () => {
    let now = 0;
    const callbacks: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => callbacks.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.stubGlobal("performance", { now: () => now });
    const seen: number[] = [];
    const animator = createSpringAnimator(300, (v) => seen.push(v));
    const onRest = vi.fn();

    animator.to(0, { onRest });
    for (let i = 0; i < 200 && callbacks.length > 0; i++) {
      now += 16;
      callbacks.shift()?.(now);
    }
    expect(onRest).toHaveBeenCalledOnce();
    expect(animator.value).toBe(0);
    expect(seen.at(-1)).toBe(0);

    animator.set(120); // le doigt reprend l'élément : suivi direct, sans animation
    expect(animator.value).toBe(120);
    expect(animator.animating).toBe(false);
  });
});
