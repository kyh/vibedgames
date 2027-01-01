import { useEffect, useState } from "react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";

import { cn } from "cn";

import { useReducedMotion } from "#/lib/reduced-motion.ts";

const WIPE_DURATION = 0.6;

/**
 * Angled crossfade from skeleton to content. While loading, the skeleton
 * renders alone. When `ready` flips, the content fades in behind a tilted
 * gradient mask sweeping across the frame while an exactly inverse mask
 * fades the skeleton out at the same moving edge — at every point the two
 * opacities sum to one, so there's no cover slab and no double exposure.
 *
 * The skeleton and content each keep ONE tree position across every phase —
 * only styles change — so nothing remounts mid-reveal (remounts replay CSS
 * entrance animations and refetch images, which reads as flashing). On
 * retire the content mask must be EXPLICITLY set to "none" — motion applies
 * MotionValue styles imperatively, so passing `undefined` leaves the last
 * inline mask in place, which keeps the wrapper a backdrop root and breaks
 * descendant backdrop-filter. Mounting with `ready` already true (cached
 * data, revisits) skips the animation entirely.
 */
export const SkeletonReveal = ({
  ready,
  skeleton,
  children,
  className,
}: {
  ready: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) => {
  const [phase, setPhase] = useState<"loading" | "wiping" | "shown">(ready ? "shown" : "loading");
  const still = useReducedMotion();

  if (ready && phase === "loading") {
    setPhase(still ? "shown" : "wiping");
  }

  if (!ready && phase !== "loading") {
    setPhase("loading");
  }

  const retired = phase === "shown";

  const progress = useMotionValue(retired ? 100 : -100);

  const contentMask = useTransform(
    progress,
    (value) => `linear-gradient(105deg, black ${value}%, transparent ${value + 100}%)`,
  );

  const skeletonMask = useTransform(
    progress,
    (value) => `linear-gradient(105deg, transparent ${value}%, black ${value + 100}%)`,
  );

  useEffect(() => {
    if (phase === "loading") {
      progress.set(-100);
    }

    const controls =
      phase === "wiping"
        ? animate(progress, 100, {
            duration: WIPE_DURATION,
            ease: "easeInOut",
            onComplete: () => {
              setPhase("shown");
            },
          })
        : null;

    return () => {
      controls?.stop();
    };
  }, [phase, progress]);

  return (
    <div className={cn("relative", className)}>
      <motion.div
        style={
          retired
            ? { WebkitMaskImage: "none", maskImage: "none" }
            : { WebkitMaskImage: contentMask, maskImage: contentMask }
        }
      >
        {ready ? children : null}
      </motion.div>
      {!retired && (
        <motion.div
          aria-hidden
          className={ready ? "pointer-events-none absolute inset-0 overflow-hidden" : undefined}
          style={ready ? { WebkitMaskImage: skeletonMask, maskImage: skeletonMask } : undefined}
        >
          {skeleton}
        </motion.div>
      )}
    </div>
  );
};
