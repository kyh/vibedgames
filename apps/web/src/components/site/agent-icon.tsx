import { AnimatePresence, motion } from "motion/react";

import { ClaudeIcon, CodexIcon, CursorIcon } from "#/components/ui/brand-icons.tsx";
import { useTurn } from "#/lib/use-turn.ts";

const AGENTS = [ClaudeIcon, CodexIcon, CursorIcon];

const TURN_MS = 2200;

/** The agents Vibedgames works with, one at a time: each rolls up as the last one leaves. */
export const AgentIcon = () => {
  const { ref, turn } = useTurn<HTMLSpanElement>(AGENTS.length, TURN_MS);
  const Icon = AGENTS[turn] ?? ClaudeIcon;

  return (
    <span ref={ref} className="grid overflow-hidden">
      <AnimatePresence initial={false}>
        <motion.span
          key={turn}
          className="col-start-1 row-start-1"
          initial={{ opacity: 0, y: "100%" }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: "-100%" }}
          transition={{ bounce: 0.2, duration: 0.5, type: "spring" }}
        >
          <Icon aria-hidden />
        </motion.span>
      </AnimatePresence>
    </span>
  );
};
