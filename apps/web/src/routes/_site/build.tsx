import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { motion, useInView } from "motion/react";
import { CheckIcon, CopyIcon } from "lucide-react";

import { Button } from "@repo/ui/components/button";

import { buildDoc, OFFERINGS } from "#/content/build.ts";
import { docHandler, docHead, varyHeaders } from "#/lib/doc-route.ts";
import { OfferingCard } from "#/components/site/offering-card.tsx";
import { ClaudeIcon, CodexIcon, CursorIcon } from "#/components/ui/brand-icons.tsx";
import { FadeInBlur } from "#/components/ui/fade-in-blur.tsx";
import { chromatic, RollingLabel, RollingText } from "#/components/ui/rolling-text.tsx";
import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

const InstallPrompt = () => {
  const { copied, copy } = useCopyToClipboard({ successToast: PASTE_IN_AGENT_TOAST });

  return (
    <FadeInBlur className="mt-8 flex flex-col items-center gap-2">
      <Button
        onClick={() => {
          copy(INSTALL_PROMPT);
        }}
        aria-label="Copy install prompt"
      >
        <RollingLabel
          words={["Install Prompt", "Paste in your agent"]}
          index={copied === null ? 0 : 1}
        />
        <motion.span
          key={copied === null ? "copy" : "check"}
          data-icon="inline-end"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ damping: 20, stiffness: 400, type: "spring" }}
          className="flex items-center justify-center"
        >
          {copied === null ? <CopyIcon /> : <CheckIcon />}
        </motion.span>
      </Button>
      <span className="text-muted-foreground flex items-center gap-2 text-xs">
        <span>Works with any agent</span>
        <span className="flex items-center gap-1.5">
          <ClaudeIcon className="size-3.5" />
          <CodexIcon className="size-3.5" />
          <CursorIcon className="size-3.5" />
        </span>
      </span>
    </FadeInBlur>
  );
};

const ROLL_PALETTE = [
  "hsl(12 90% 66%)",
  "hsl(31 95% 62%)",
  "hsl(50 94% 57%)",
  "hsl(125 55% 60%)",
  "hsl(204 75% 60%)",
];

const randomOffset = () => ({
  rotate: (Math.random() - 0.5) * 20,
  x: (Math.random() - 0.5) * 10,
  y: (Math.random() - 0.5) * 10,
});

const ZERO_OFFSET = { rotate: 0, x: 0, y: 0 };

const SPRING = {
  damping: 14,
  mass: 1,
  stiffness: 110,
  type: "spring" as const,
};

const MOBILE_CARD_CQW = 55;
const MOBILE_CARD_ASPECT = 0.8;
const MOBILE_STEP_CQW = 23;

const MOBILE_POSITIONS = [
  { left: 2, rotate: -7 },
  { left: 42, rotate: 5 },
  { left: 8, rotate: 8 },
  { left: 40, rotate: -4 },
  { left: 0, rotate: -3 },
] as const;

const MOBILE_STACK_CQW =
  MOBILE_STEP_CQW * (MOBILE_POSITIONS.length - 1) + MOBILE_CARD_CQW / MOBILE_CARD_ASPECT;

const OfferingsDeckDesktop = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [offsets, setOffsets] = useState(() => OFFERINGS.map(() => ZERO_OFFSET));

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- the scatter is random, so it can only be drawn after hydration; seeding it in state would mismatch the server render
    setOffsets(OFFERINGS.map(randomOffset));
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    const rect = container.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    const idx = Math.min(OFFERINGS.length - 1, Math.max(0, Math.floor(ratio * OFFERINGS.length)));

    if (idx === activeIdx) {
      return;
    }

    if (activeIdx !== null) {
      setOffsets((prev) => prev.map((o, i) => (i === activeIdx ? randomOffset() : o)));
    }

    setActiveIdx(idx);
  };

  const handleMouseLeave = () => {
    if (activeIdx !== null) {
      setOffsets((prev) => prev.map((o, i) => (i === activeIdx ? randomOffset() : o)));
    }

    setActiveIdx(null);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="hidden items-center justify-center sm:flex"
    >
      {OFFERINGS.map((card, i) => {
        const off = offsets[i] ?? ZERO_OFFSET;
        const isActive = activeIdx === i;

        const cardTarget = isActive
          ? { rotate: 0, scale: 1.1, x: "0%", y: "0%" }
          : {
              rotate: off.rotate,
              scale: 1,
              x: `${off.x}%`,
              y: `${off.y}%`,
            };

        const innerX = activeIdx === null || activeIdx === i ? "0%" : `${80 / (i - activeIdx)}%`;

        return (
          <motion.div
            key={card.index}
            animate={cardTarget}
            transition={SPRING}
            style={{ zIndex: card.zIndex }}
            className="relative aspect-[0.8] w-[min(16rem,20vw+3rem)] shrink-0 md:w-[min(16rem,20vw+2rem)] rounded-[0.6em] first:ml-0 [&:not(:first-child)]:-ml-20"
          >
            <motion.div
              animate={{ x: innerX }}
              transition={SPRING}
              style={{ backgroundColor: card.color }}
              className="size-full rounded-[0.6em] p-5 text-black shadow-paper"
            >
              <OfferingCard
                card={card}
                onActivate={() => {
                  setActiveIdx(i);
                }}
              />
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
};

const mobileCardTarget = (isInView: boolean, isActive: boolean, rotate: number) => {
  if (!isInView) {
    return { opacity: 0, rotate: 0, scale: 0.9, y: 20 };
  }

  return isActive
    ? { opacity: 1, rotate: 0, scale: 1.15, y: 0 }
    : { opacity: 1, rotate, scale: 1, y: 0 };
};

const OfferingsDeckMobile = () => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { margin: "-100px", once: true });
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- backdrop dismissal for a decorative deck; every card is a real button, and a container that took focus would only add a dead tab stop
    <div
      ref={ref}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setActiveIdx(null);
        }
      }}
      className="relative my-auto w-full"
      style={{ height: `${MOBILE_STACK_CQW}cqw` }}
    >
      {OFFERINGS.map((card, i) => {
        const p = MOBILE_POSITIONS[i] ?? { left: 0, rotate: 0 };
        const isActive = activeIdx === i;
        const activeP = activeIdx === null ? null : MOBILE_POSITIONS[activeIdx];

        let innerX = "0%";
        let innerY = "0%";

        if (activeP && activeIdx !== null && !isActive) {
          innerX = `${Math.sign(p.left - activeP.left) * 40}%`;
          innerY = `${Math.sign(i - activeIdx) * 40}%`;
        }

        const cardTarget = mobileCardTarget(isInView, isActive, p.rotate);

        const transition = {
          damping: 14,
          delay: isInView && activeIdx === null ? 0.05 * i : 0,
          stiffness: 90,
          type: "spring" as const,
        };

        return (
          <motion.div
            key={card.index}
            initial={{ opacity: 0, rotate: 0, scale: 0.9, y: 20 }}
            animate={cardTarget}
            transition={transition}
            style={{
              aspectRatio: MOBILE_CARD_ASPECT,
              left: `${p.left}%`,
              top: `${i * MOBILE_STEP_CQW}cqw`,
              transformOrigin: "center center",
              width: `${MOBILE_CARD_CQW}cqw`,
              zIndex: isActive ? 50 : card.zIndex,
            }}
            className="absolute rounded-xl"
          >
            <motion.div
              animate={{ x: innerX, y: innerY }}
              transition={SPRING}
              style={{ backgroundColor: card.color }}
              className="size-full rounded-xl p-4 text-black shadow-paper"
            >
              <OfferingCard
                card={card}
                onActivate={() => {
                  setActiveIdx(i);
                }}
              />
            </motion.div>
          </motion.div>
        );
      })}
    </div>
  );
};

const OfferingsDeck = () => (
  <section className="relative flex flex-1 flex-col items-center justify-center overflow-x-clip sm:min-h-dvh sm:flex-none sm:gap-20 sm:[@media(max-height:44rem)]:gap-10 sm:[@media(max-height:44rem)]:pt-rail sm:[@media(max-height:44rem)]:pb-6">
    <header className="shrink-0 px-6 pt-4 text-center sm:pt-0 md:px-rail-text">
      <FadeInBlur>
        <h1 className="text-3xl font-medium leading-[0.9] -tracking-[0.03em] sm:text-5xl">
          A game studio
          <br />
          <span className="text-muted-foreground">
            for your{" "}
            <RollingText
              words={["claude", "codex", "cursor", "agent"]}
              color={chromatic({ palette: ROLL_PALETTE })}
            />
          </span>
        </h1>
      </FadeInBlur>
      <InstallPrompt />
    </header>

    <OfferingsDeckDesktop />
    <div className="mx-auto mt-4 flex w-full max-w-sm flex-1 flex-col px-4 @container sm:hidden">
      <OfferingsDeckMobile />
    </div>
  </section>
);

const BuildPage = () => (
  <main className="flex min-h-svh flex-col pt-rail pb-rail sm:block sm:py-0">
    <OfferingsDeck />
  </main>
);

export const Route = createFileRoute("/_site/build")({
  component: BuildPage,
  head: () => docHead(buildDoc),
  headers: varyHeaders(),
  server: { handlers: { GET: docHandler(buildDoc) } },
});
