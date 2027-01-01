import { useEffect, useRef } from "react";
import type {
  ListedReference,
  ReferenceDetail as Detail,
} from "@repo/contract/references/references-schema";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import type { MotionValue } from "motion/react";
import { motion, useTransform } from "motion/react";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, CopyIcon, XIcon } from "lucide-react";

import { CreatorAvatar } from "#/components/references/creator-avatar.tsx";
import { ReferenceFacts } from "#/components/references/reference-facts.tsx";
import { USUAL_ASPECT } from "#/components/references/reference-grid.tsx";
import { ReferencePlayer } from "#/components/references/reference-player.tsx";
import { KIND_NAMES } from "#/components/references/reference-source.ts";
import { StillImage } from "#/components/references/still-image.tsx";
import { cardOf, useFlight } from "#/components/references/use-flight.ts";
import { PASTE_IN_AGENT_TOAST, useCopyToClipboard } from "#/lib/use-copy-to-clipboard.ts";

/** What the grid already knows of a reference: enough to show it before the rest has loaded. */
export type Outline = Pick<
  ListedReference,
  "description" | "id" | "image_url" | "kind" | "name" | "tags" | "video_url"
> &
  Partial<Pick<ListedReference, "credit" | "game">>;

const promptFor = ({ id, kind, name, video_url: videoUrl }: Outline) =>
  ({
    capture: `Study the Vibedgames capture "${name}" ${videoUrl === null ? "and give my game the same look" : "and give my game the same feel"}. Open it with \`vg references get ${id}\` (or the references_get tool)${videoUrl === null ? "." : " and read the timing off its frames."}`,
    prefab: `Add the Vibedgames prefab "${name}" to my game. Get it with \`vg references get ${id}\` (or the references_get tool), then fit its colour, size and timing to the game.`,
    model: `Use the Vibedgames model "${name}" in my game. Get it with \`vg references get ${id}\` (or the references_get tool), then play its animations by name and colour it to fit the game.`,
  })[kind];

const CopyPrompt = ({ prompt }: { prompt: string }) => {
  const { copied, copy } = useCopyToClipboard({ successToast: PASTE_IN_AGENT_TOAST });

  return (
    <Button
      onClick={() => {
        copy(prompt);
      }}
    >
      {copied === null ? (
        <CopyIcon data-icon="inline-start" />
      ) : (
        <CheckIcon data-icon="inline-start" />
      )}
      Copy prompt
    </Button>
  );
};

const StepButton = ({
  children,
  id,
  label,
}: {
  children: React.ReactNode;
  id: string | undefined;
  label: string;
}) =>
  id === undefined ? (
    <Button size="icon-sm" variant="secondary" aria-label={label} disabled>
      {children}
    </Button>
  ) : (
    <Button
      size="icon-sm"
      variant="secondary"
      nativeButton={false}
      aria-label={label}
      render={
        <Link
          to="/references/$id"
          params={{ id }}
          search
          replace
          resetScroll={false}
          preload="render"
        />
      }
    >
      {children}
    </Button>
  );

interface Steps {
  next: string | undefined;
  previous: string | undefined;
}

const useKeys = ({
  enabled,
  next,
  onClose,
  onStep,
  previous,
}: Steps & { enabled: boolean; onClose: () => void; onStep: (id: string) => void }) => {
  useEffect(() => {
    const listening = new AbortController();

    const onKeyDown = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLInputElement;

      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }

      if (event.key === "Escape") {
        onClose();
      }

      const step = { ArrowLeft: previous, ArrowRight: next }[event.key];

      if (step !== undefined && !typing) {
        onStep(step);
      }
    };

    if (enabled) {
      window.addEventListener("keydown", onKeyDown, { signal: listening.signal });
    }

    return () => {
      listening.abort();
    };
  }, [enabled, next, onClose, onStep, previous]);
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
  const { description, id, image_url: imageUrl, kind, name, tags, video_url: videoUrl } = outline;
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
    <section
      aria-label={name}
      inert={!isPresent}
      className="md:left-rail max-md:top-rail fixed inset-0 z-10"
    >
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
          "absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain lg:overflow-visible",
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
            <div className="flex h-rail shrink-0 items-center justify-between px-4 lg:pr-6 max-lg:sticky max-lg:top-0 max-lg:z-10 max-lg:bg-black max-lg:after:absolute max-lg:after:inset-x-0 max-lg:after:top-full max-lg:after:h-4 max-lg:after:bg-linear-to-b max-lg:after:from-black max-lg:after:to-transparent">
              <Button size="icon-sm" variant="secondary" aria-label="Close" onClick={onClose}>
                <XIcon />
              </Button>
              <div className="flex gap-2">
                <StepButton id={previous} label="Previous reference">
                  <ArrowLeftIcon />
                </StepButton>
                <StepButton id={next} label="Next reference">
                  <ArrowRightIcon />
                </StepButton>
              </div>
            </div>
            <div
              key={id}
              className="space-y-8 px-4 pt-4 pb-10 lg:pr-6 select-text lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain"
            >
              <header className="flex flex-col items-center text-center text-sm">
                <CreatorAvatar reference={outline} className="mb-4 size-12" />
                <p className="text-muted-foreground font-medium">{KIND_NAMES[kind]}</p>
                <h1 className="mt-0.5 text-base font-medium">{name}</h1>
                <p className="mt-3 text-(length:--text-ui) leading-relaxed text-balance">
                  {description}
                </p>
                {tags.length > 0 && (
                  <ul aria-label="Tags" className="mt-4 flex flex-wrap justify-center gap-1.5">
                    {tags.map((tag) => (
                      <li key={tag} className="flex">
                        <Badge>{tag}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-5">
                  <CopyPrompt prompt={promptFor(outline)} />
                </div>
              </header>
              {detail && (
                <ReferenceFacts
                  reference={detail}
                  onSeek={(seconds) => {
                    if (player.current) {
                      player.current.pause();
                      player.current.currentTime = seconds;
                    }
                  }}
                />
              )}
              {failed && (
                <p className="text-muted-foreground text-center text-(length:--text-ui)">
                  Couldn’t load the rest of it. Try reloading.
                </p>
              )}
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};
