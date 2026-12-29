import { motion } from "motion/react";
import { CheckIcon, ChevronRightIcon, CopyIcon } from "lucide-react";

import type { Offering } from "#/content/build.ts";
import { RollingLabel } from "#/components/ui/rolling-text.tsx";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

export const OfferingCard = ({ card, onActivate }: { card: Offering; onActivate?: () => void }) => {
  const { copied, copy } = useCopyToClipboard({ successToast: PASTE_IN_AGENT_TOAST });

  return (
    <button
      type="button"
      onClick={() => {
        copy(card.tag);
        onActivate?.();
      }}
      aria-label={`Copy prompt: ${card.tag}`}
      className="group flex size-full cursor-pointer flex-col justify-between rounded-[inherit] text-left outline-none focus-visible:ring-2 focus-visible:ring-white"
    >
      <div className="font-mono text-3xs uppercase tracking-[0.2em]">
        <span>{card.index}</span>
      </div>
      <p className="text-xl font-medium leading-[0.9] -tracking-[0.03em] lg:text-2xl">
        {card.title}. <span className="opacity-60">{card.desc}</span>
      </p>
      <div className="-mx-5 -mb-5 flex w-[calc(100%+2.5rem)] items-start gap-1.5 border-t border-dashed border-black/40 px-5 pt-4 pb-5 font-mono text-2xs leading-snug">
        <span className="flex h-[1lh] shrink-0 items-center">
          <ChevronRightIcon className="size-3 opacity-60 transition-opacity group-hover:opacity-100" />
        </span>
        <span className="flex-1 opacity-60 transition-opacity group-hover:opacity-100">
          <RollingLabel
            words={[card.tag, "Paste in your agent"]}
            index={copied === null ? 0 : 1}
            fluid={false}
          />
        </span>
        <motion.span
          key={copied === null ? "copy" : "check"}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ damping: 20, stiffness: 400, type: "spring" }}
          className="flex h-[1lh] shrink-0 items-center justify-center opacity-60 transition-opacity group-hover:opacity-100"
        >
          {copied === null ? <CopyIcon className="size-3" /> : <CheckIcon className="size-3" />}
        </motion.span>
      </div>
    </button>
  );
};
