import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { animate, AnimatePresence, motion, useMotionValue } from "motion/react";
import type { MotionValue, ValueAnimationTransition } from "motion/react";

import { noise } from "#/lib/noise.ts";
import { useReducedMotion } from "#/lib/reduced-motion.ts";

const NBSP = "\u00A0";
const glyph = (char: string) => (char === " " ? NBSP : char);

const EASE = [0.34, 1.56, 0.64, 1] as const;

const WORD_MS = 2200;

const ROLL_S = 0.3;
const STAGGER_S = 0.045;
const TRAIL_S = 0.05;
const TINT_FADE_S = 0.28;

const TILT_DEG = 3;

const settleWidth = (
  width: MotionValue<number | "auto">,
  target: number,
  transition: ValueAnimationTransition<number | "auto">,
) => {
  if (width.get() === "auto") {
    width.set(target);

    return null;
  }

  return animate(width, target, transition);
};

const measureChar = (els: Map<string, HTMLSpanElement>, char: string) => {
  if (!char) {
    return 0;
  }

  const el = els.get(glyph(char));

  return el ? el.getBoundingClientRect().width : null;
};

const tintAt = (palette: readonly string[], along: number) => {
  const place = along * (palette.length - 1);
  const stop = Math.min(Math.floor(place), palette.length - 2);
  const mix = Math.round((place - stop) * 100);

  return `color-mix(in oklab, ${palette[stop + 1]} ${mix}%, ${palette[stop]})`;
};

interface RollingColumnProps {
  candidates: string[];
  char: string;
  delay: number;
  tilt: number;
  tint: string;
  wordKey: number;
}

const RollingColumn = ({ candidates, char, delay, tilt, tint, wordKey }: RollingColumnProps) => {
  const sizerRef = useRef<HTMLSpanElement>(null);
  const candidateEls = useRef(new Map<string, HTMLSpanElement>());
  const width = useMotionValue<number | "auto">("auto");

  useEffect(() => {
    const target = measureChar(candidateEls.current, char);

    const controls =
      target === null
        ? null
        : settleWidth(width, target, {
            delay: delay + TRAIL_S,
            duration: ROLL_S,
            ease: "easeOut",
          });

    return () => {
      controls?.stop();
    };
  }, [char, width, delay]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      const target = measureChar(candidateEls.current, char);

      if (target !== null) {
        width.set(target);
      }
    });

    if (sizerRef.current) {
      observer.observe(sizerRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, [char, width]);

  const rollIn = { delay: delay + TRAIL_S, duration: ROLL_S, ease: EASE };
  const rollOut = { delay, duration: ROLL_S, ease: EASE };
  const fade = { delay: rollIn.delay + ROLL_S, duration: TINT_FADE_S, ease: "linear" } as const;

  return (
    <motion.span
      aria-hidden
      style={{ width }}
      className="relative -my-[0.2em] inline-flex min-w-0 justify-center overflow-x-visible py-[0.2em] [overflow-y:clip]"
    >
      <span ref={sizerRef} className="invisible inline-grid">
        {candidates.map((candidate) => (
          <span
            key={candidate}
            ref={(el) => {
              if (el) {
                candidateEls.current.set(candidate, el);
              } else {
                candidateEls.current.delete(candidate);
              }
            }}
            style={{ gridArea: "1 / 1", justifySelf: "start" }}
          >
            {candidate}
          </span>
        ))}
      </span>
      <AnimatePresence initial={false}>
        <motion.span
          key={wordKey}
          className="absolute inset-0 flex items-center justify-center will-change-transform"
          style={{ color: `color-mix(in oklab, ${tint} calc(var(--flash) * 100%), currentColor)` }}
          initial={{ "--flash": 1, rotate: tilt, y: "-100%" }}
          animate={{
            "--flash": 0,
            rotate: 0,
            transition: { "--flash": fade, rotate: rollIn, y: rollIn },
            y: "0%",
          }}
          exit={{ rotate: -tilt, transition: rollOut, y: "100%" }}
        >
          {glyph(char)}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
};

const columnsOf = (words: readonly string[]) => {
  const longest = Math.max(...words.map(({ length }) => length));

  return Array.from({ length: longest }, (_, i) => [
    ...new Set(words.flatMap((word) => word[i] ?? []).map(glyph)),
  ]);
};

interface RollingTextProps {
  /** The colours a word rolls in with, swept across it, before it settles to the text's own. */
  palette: readonly string[];
  /** The first is what a screen reader hears, and all there is for someone who asked for less motion. */
  words: readonly string[];
}

/** Takes turns with its words, each letter rolling out from under the next. */
export const RollingText = ({ palette, words }: RollingTextProps) => {
  const [index, setIndex] = useState(0);
  const still = useReducedMotion();

  useEffect(() => {
    const timer = still
      ? undefined
      : setInterval(() => {
          setIndex((i) => (i + 1) % words.length);
        }, WORD_MS);

    return () => {
      clearInterval(timer);
    };
  }, [still, words.length]);

  const columns = useMemo(() => columnsOf(words), [words]);
  const word = words[index] ?? "";

  if (still) {
    return <span className="inline-flex">{words[0]}</span>;
  }

  return (
    <span className="inline-flex">
      <span className="sr-only">{words[0]}</span>
      {columns.map((candidates, i) => (
        <RollingColumn
          key={i}
          candidates={candidates}
          char={word[i] ?? ""}
          delay={i * STAGGER_S}
          tilt={TILT_DEG * noise(i, 3)}
          tint={tintAt(palette, i / (columns.length - 1))}
          wordKey={index}
        />
      ))}
    </span>
  );
};

const LABEL_ROLL = { duration: 0.3, ease: EASE };

/** A label that rolls over to the next, and takes its width. */
export const RollingLabel = ({ label }: { label: string }) => {
  const still = useReducedMotion();
  const width = useMotionValue<number | "auto">("auto");

  const measure = useCallback(
    (el: HTMLSpanElement) => {
      const controls = settleWidth(width, el.getBoundingClientRect().width, {
        duration: 0.3,
        ease: "easeOut",
      });

      return () => {
        controls?.stop();
      };
    },
    [width],
  );

  if (still) {
    return <span className="inline-flex">{label}</span>;
  }

  return (
    <motion.span
      style={{ width }}
      className="relative -my-[0.2em] inline-grid py-[0.2em] [overflow:clip]"
    >
      <span
        key={label}
        ref={measure}
        aria-hidden
        className="invisible whitespace-nowrap"
        style={{ gridArea: "1 / 1", justifySelf: "start" }}
      >
        {label}
      </span>
      <AnimatePresence initial={false}>
        <motion.span
          key={label}
          className="absolute inset-0 flex items-center whitespace-nowrap will-change-transform"
          initial={{ y: "-115%" }}
          animate={{ y: "0%" }}
          exit={{ y: "115%" }}
          transition={LABEL_ROLL}
        >
          {label}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
};

/** One of several lines, which roll over in a space that fits them all. */
export const RollingLine = ({ index, lines }: { index: number; lines: readonly string[] }) => {
  const still = useReducedMotion();
  const line = lines[index];

  if (still) {
    return <span className="inline-flex">{line}</span>;
  }

  return (
    <span className="relative grid grid-cols-1 [overflow-y:clip]">
      {lines.map((each) => (
        <span key={each} aria-hidden className="invisible" style={{ gridArea: "1 / 1" }}>
          {each}
        </span>
      ))}
      <AnimatePresence initial={false}>
        <motion.span
          key={line}
          className="absolute inset-0 will-change-transform"
          initial={{ y: "-110%" }}
          animate={{ y: "0%" }}
          exit={{ y: "110%" }}
          transition={LABEL_ROLL}
        >
          {line}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};
