import { cn } from "cn";
import { AnimatePresence, motion } from "motion/react";

import { ClaudeIcon, CodexIcon, CursorIcon } from "#/components/ui/brand-icons.tsx";
import { useTurn } from "#/lib/use-turn.ts";

const CLAUDE = { Icon: ClaudeIcon, tile: "bg-[#d97757] text-white" };

const AGENTS = [
  CLAUDE,
  { Icon: CodexIcon, tile: "bg-white text-black" },
  { Icon: CursorIcon, tile: "bg-[#14120b] text-[#edecec]" },
];

const TURN_MS = 2200;

/** The agents Vibedgames works with, each on a tile of its own colours that rolls up as the last one leaves. */
export const AgentIcon = () => {
  const { ref, turn } = useTurn<HTMLSpanElement>(AGENTS.length, TURN_MS);
  const { Icon, tile } = AGENTS[turn] ?? CLAUDE;

  return (
    <span
      ref={ref}
      aria-hidden
      className="relative mr-[0.16em] inline-grid size-[0.86em] -translate-y-[0.06em] overflow-hidden rounded-[0.22em] align-middle"
    >
      <AnimatePresence initial={false}>
        <motion.span
          key={turn}
          className={cn("col-start-1 row-start-1 grid place-items-center", tile)}
          initial={{ opacity: 0, y: "100%" }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: "-100%" }}
          transition={{ bounce: 0.2, duration: 0.5, type: "spring" }}
        >
          <Icon aria-hidden className="size-[0.56em]" />
        </motion.span>
      </AnimatePresence>
      <span className="shadow-rim absolute inset-0 rounded-[inherit]" />
    </span>
  );
};
