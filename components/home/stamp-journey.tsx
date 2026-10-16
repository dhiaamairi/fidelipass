"use client";

// Section « faites défiler : la carte se remplit » de l'accueil. La section est haute de plusieurs
// écrans ; son contenu reste collé à l'écran pendant qu'on la parcourt, et la progression du
// défilement pilote la vraie carte de fidélité : inscription, tampons qui s'impriment un à un,
// puis récompense, avec les messages que la carte reçoit vraiment.
// Le défilement reste celui de la page (rien n'est détourné) ; avec « Réduire les animations »,
// les tampons et les messages apparaissent en fondu, sans glissement.
import { useEffect, useRef, useState } from "react";
import type { CardDesign } from "@/lib/card-design/schema";
import { useT } from "@/lib/i18n/client";
import type { MiniCardData } from "./content";
import { journeyAt, sectionProgress, type JourneyStage } from "./journey";
import { PhoneNotice, WalletPhone } from "./phone";

type Notice = { header: string; body: string };

type Props = {
  card: MiniCardData;
  design: CardDesign;
  steps: { stage: JourneyStage; title: string; text: string }[];
  welcome: Notice;
  reward: Notice;
  stampMessage: string; // « Votre carte : %@ » (Apple Wallet)
  eyebrow: string;
  title: string;
  now: string; // « maintenant », heure de la notification
};

const STAGE_INDEX: Record<JourneyStage, number> = { welcome: 0, stamps: 1, reward: 2 };

export function StampJourney({ card, design, steps, welcome, reward, stampMessage, eyebrow, title, now }: Props) {
  const common = useT("common");
  const goal = card.state.goal;
  const section = useRef<HTMLElement>(null);
  // Sans JavaScript : une carte à moitié remplie, plutôt qu'une carte vide.
  const [state, setState] = useState<{ stage: JourneyStage; balance: number }>({ stage: "stamps", balance: Math.ceil(goal / 2) });

  useEffect(() => {
    const el = section.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      const progress = sectionProgress(rect.top, rect.height, window.innerHeight);
      // La barre suit chaque image (variable CSS) ; la carte ne se redessine que si son état change.
      el.style.setProperty("--journey", String(progress));
      const next = journeyAt(progress, goal);
      setState((prev) => (prev.stage === next.stage && prev.balance === next.balance ? prev : next));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [goal]);

  const active = STAGE_INDEX[state.stage];
  const notice =
    state.stage === "welcome"
      ? { key: "welcome", header: welcome.header, body: welcome.body }
      : state.stage === "reward"
        ? { key: "reward", header: reward.header, body: reward.body }
        : { key: `stamp-${state.balance}`, header: stampMessage.replace("%@", `${state.balance} / ${goal}`), body: "" };

  return (
    <section ref={section} id="parcours" aria-labelledby="parcours-titre" className="relative mt-24 h-[280vh] scroll-mt-16 sm:mt-32 sm:h-[300vh]">
      <div className="sticky top-16 flex h-[calc(100svh-4rem)] items-center overflow-hidden">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-5 px-4 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div className="flex flex-col gap-5 lg:gap-8">
            <header className="flex flex-col gap-3">
              <p className="font-mono text-xs font-semibold tracking-[0.22em] text-muted uppercase">{eyebrow}</p>
              <h2 id="parcours-titre" className="text-[clamp(2rem,5vw,3.5rem)] leading-[1.04] font-bold tracking-[-0.05em]">
                {title}
              </h2>
            </header>

            <ol className="flex flex-col gap-1 lg:gap-3">
              {steps.map((step, i) => {
                const current = i === active;
                const done = i < active;
                return (
                  <li
                    key={step.stage}
                    aria-current={current ? "step" : undefined}
                    className={`flex gap-4 rounded-2xl p-3 transition-[opacity,background-color] duration-300 lg:p-4 ${
                      current ? "bg-surface shadow-[var(--elevation-card)]" : "opacity-45 max-lg:sr-only"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-colors duration-300 ${
                        current || done ? "bg-ink text-surface" : "bg-fill text-muted"
                      }`}
                    >
                      {done ? "✓" : i + 1}
                    </span>
                    <span className="flex flex-col gap-1">
                      <span className="text-base font-semibold tracking-[-0.01em] sm:text-lg lg:text-xl">{step.title}</span>
                      <span className="text-sm text-muted sm:text-base [@media(max-height:620px)]:hidden">{step.text}</span>
                    </span>
                  </li>
                );
              })}
            </ol>

            <div aria-hidden className="flex items-center gap-4">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-fill">
                <div className="h-full origin-left rounded-full bg-ink" style={{ transform: "scaleX(var(--journey, 0))" }} />
              </div>
              <span className="w-24 text-right text-sm font-semibold tabular-nums">
                {state.balance} / {goal} {common("card.units.stamps", { count: goal })}
              </span>
            </div>
          </div>

          <div className="mx-auto">
            {/* Haut du téléphone seulement, sans QR code : ici, ce sont les tampons qui comptent. */}
            <WalletPhone
              card={{ ...card, state: { ...card.state, balance: state.balance } }}
              design={design}
              qr={false}
              cut
              className="w-fit [--phone-zoom:0.46] sm:[--phone-zoom:0.56] lg:[--phone-zoom:0.66] [@media(max-height:620px)]:[--phone-zoom:0.36]"
              notice={<PhoneNotice key={notice.key} app={card.merchant} header={notice.header} body={notice.body} now={now} />}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
