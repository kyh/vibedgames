import { useEffect, useEffectEvent, useRef } from "react";
import type { ReferenceDetail as Detail } from "@repo/contract/references/references-schema";
import { cn } from "cn";
import type { MotionValue } from "motion/react";
import { motion, useTransform } from "motion/react";

import { USUAL_ASPECT } from "#/components/references/reference-grid.tsx";
import type { Outline, Steps } from "#/components/references/reference-panel.tsx";
import { ReferencePanel } from "#/components/references/reference-panel.tsx";
import { ReferencePlayer } from "#/components/references/reference-player.tsx";
import { StillImage } from "#/components/references/still-image.tsx";
import { cardOf, useFlight } from "#/components/references/use-flight.ts";

interface Keys extends Steps {
  enabled: boolean;
  onClose: () => void;
  onStep: (id: string) => void;
}

const useKeys = ({ enabled, next, onClose, onStep, previous }: Keys) => {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    if (event.key === "Escape") {
      onClose();
    }

    const step = { ArrowLeft: previous, ArrowRight: next }[event.key];

    if (step !== undefined && !(event.target instanceof HTMLInputElement)) {
      onStep(step);
    }
  });

  useEffect(() => {
    const listening = new AbortController();

    if (enabled) {
      window.addEventListener(
        "keydown",
        (event) => {
          onKeyDown(event);
        },
        { signal: listening.signal },
      );
    }

    return () => {
      listening.abort();
    };
  }, [enabled]);
};

interface ReferenceDetailProps extends Steps {
  aspect: number | undefined;
  /** Undefined until it has loaded. */
  detail: Detail | undefined;
  failed: boolean;
  feedRef: React.RefObject<HTMLElement | null>;
  onAspect: (id: string, aspect: number) => void;
  onClose: () => void;
  onStep: (id: string) => void;
  outline: Outline;
  progress: MotionValue<number>;
}

/**
 * One reference, opened over the grid: its recording on a stage, and a panel
 * beside it that slides in as the feed moves over. Below `lg` the panel goes
 * under the recording and the two scroll as one.
 */
export const ReferenceDetail = ({
  aspect = USUAL_ASPECT,
  detail,
  failed,
  feedRef,
  next,
  onAspect,
  onClose,
  onStep,
  outline,
  previous,
  progress,
}: ReferenceDetailProps) => {
  const { id, image_url: imageUrl, name, video_url: videoUrl } = outline;
  const player = useRef<HTMLVideoElement>(null);
  const cardVideo = () => cardOf(feedRef.current, id)?.querySelector("video") ?? null;

  const learnAspect = (measured: number) => {
    onAspect(id, measured);
  };

  const { isPresent, recording, slotRef } = useFlight({
    feedRef,
    id,
    onLanding: () => {
      const onCard = cardVideo();

      if (onCard && player.current) {
        onCard.currentTime = player.current.currentTime;
      }
    },
    progress,
  });

  const besideFeed = useTransform(() => `max(0px, var(--panel) * ${progress.get()})`);
  const behindFeed = useTransform(() => `calc(var(--panel) * ${progress.get() - 1})`);

  const edge = useTransform(
    () =>
      `linear-gradient(to right, transparent, #000 clamp(0px, var(--panel) * ${1 - progress.get()}, 3rem))`,
  );

  const shown = useTransform(progress, [0, 1], [0, 1]);

  useKeys({ enabled: isPresent, next, onClose, onStep, previous });

  return (
    <section aria-label={name} inert={!isPresent} className="md:left-rail fixed inset-0 z-10">
      <motion.div
        aria-hidden
        style={{ left: besideFeed }}
        initial={{ opacity: 0 }}
        animate={{ opacity: isPresent ? 1 : 0 }}
        transition={{ duration: 0.2 }}
        className="absolute inset-y-0 right-0 bg-black/95 backdrop-blur-sm lg:bg-black/70"
      />
      <div
        className={cn(
          "max-md:top-rail absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain lg:overflow-visible",
          !isPresent && "overflow-hidden",
        )}
      >
        {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape and the close button do the same */}
        <div
          onClick={({ currentTarget, target }) => {
            if (target === currentTarget) {
              onClose();
            }
          }}
          className="relative z-10 flex items-center justify-center p-4 [--room:60svh] [--share:100%] lg:absolute lg:inset-y-0 lg:right-0 lg:left-(--panel) lg:p-0 lg:[--room:calc(100svh-8rem)] lg:[--share:75%]"
        >
          <div
            ref={slotRef}
            style={{
              aspectRatio: aspect,
              width: `min(var(--share), calc(var(--room) * ${aspect}))`,
            }}
          >
            <motion.div style={recording} className="shadow-surface size-full origin-top-left">
              {videoUrl === null ? (
                <StillImage
                  key={id}
                  src={imageUrl}
                  label={name}
                  onAspect={learnAspect}
                  className="size-full"
                />
              ) : (
                <ReferencePlayer
                  key={id}
                  ref={player}
                  src={videoUrl}
                  label={name}
                  card={cardVideo}
                  timings={detail?.timings ?? []}
                  onAspect={learnAspect}
                />
              )}
            </motion.div>
          </div>
        </div>
        <motion.div
          style={{ maskImage: edge }}
          className="lg:absolute lg:inset-y-0 lg:left-0 lg:w-(--panel) lg:overflow-hidden"
        >
          <motion.div
            style={{ opacity: shown, x: behindFeed }}
            className="flex flex-col lg:h-full lg:bg-black/60"
          >
            <ReferencePanel
              outline={outline}
              detail={detail}
              failed={failed}
              next={next}
              previous={previous}
              onClose={onClose}
              onSeek={(seconds) => {
                if (player.current) {
                  player.current.pause();
                  player.current.currentTime = seconds;
                }
              }}
            />
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};
