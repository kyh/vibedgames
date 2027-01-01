import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { ReferenceDetail } from "@repo/contract/references/references-schema";
import { Button } from "@repo/ui/components/button";
import { cn } from "cn";
import { motion, useAnimationFrame, useMotionValue, useTransform } from "motion/react";
import { PauseIcon } from "lucide-react";

import { PlayIcon } from "#/components/ui/play-icon.tsx";
import { playVideo } from "#/lib/play-video.ts";
import { useReducedMotion } from "#/lib/reduced-motion.ts";

const paint = (from: HTMLVideoElement, onto: HTMLCanvasElement) => {
  onto.width = from.videoWidth;
  onto.height = from.videoHeight;
  onto.getContext("2d")?.drawImage(from, 0, 0);
};

interface ReferencePlayerProps {
  /** The grid's own copy of this recording: this one starts on the frame that one had reached. */
  card: () => HTMLVideoElement | null;
  label: string;
  onAspect: (aspect: number) => void;
  ref: React.RefObject<HTMLVideoElement | null>;
  src: string;
  timings: ReferenceDetail["timings"];
}

/** A reference's recording, looping, with a scrubber marked where each thing in it happens. */
export const ReferencePlayer = ({
  card,
  label,
  onAspect,
  ref,
  src,
  timings,
}: ReferencePlayerProps) => {
  const still = useReducedMotion();
  const underlay = useRef<HTMLCanvasElement>(null);
  const scrubber = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const [isRunning, setIsRunning] = useState<boolean>();
  const playing = isRunning ?? !still;
  const [length, setLength] = useState(0);
  const played = useMotionValue(0);
  const fill = useTransform(played, (part) => `inset(0 ${(1 - part) * 100}% 0 0 round 1rem)`);

  const pickUp = useEffectEvent(() => {
    const from = card();

    if (from && from.videoWidth > 0 && underlay.current && ref.current) {
      paint(from, underlay.current);
      ref.current.currentTime = from.currentTime;
    }
  });

  useLayoutEffect(() => {
    pickUp();
  }, []);

  useEffect(() => {
    if (still) {
      ref.current?.pause();
    } else if (ref.current) {
      void playVideo(ref.current);
    }
  }, [ref, still]);

  useAnimationFrame(() => {
    const at = ref.current?.currentTime ?? 0;

    if (length > 0 && scrubber.current && clock.current) {
      played.set(at / length);
      scrubber.current.value = String(at);
      clock.current.textContent = `${Math.round(at * 1000)} ms`;
    }
  });

  const toggle = () => {
    const video = ref.current;

    if (video?.paused === true) {
      void playVideo(video);
    } else {
      video?.pause();
    }
  };

  return (
    <div className="group bg-card relative size-full overflow-hidden rounded-[inherit]">
      <canvas ref={underlay} aria-hidden className="absolute inset-0 size-full" />
      <video
        ref={ref}
        src={src}
        aria-label={label}
        loop
        muted
        playsInline
        preload="auto"
        onClick={toggle}
        onPlay={() => {
          setIsRunning(true);
        }}
        onPause={() => {
          setIsRunning(false);
        }}
        onLoadedMetadata={({ currentTarget: { duration, videoHeight, videoWidth } }) => {
          setLength(duration);

          if (videoHeight > 0) {
            onAspect(videoWidth / videoHeight);
          }
        }}
        className="absolute inset-0 size-full object-cover"
      />
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 flex items-center gap-3 bg-linear-to-t from-black/70 to-transparent px-3 pt-12 pb-3 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100",
          playing && "opacity-0",
        )}
      >
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={playing ? "Pause" : "Play"}
          onClick={toggle}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </Button>
        <div className="has-focus-visible:outline-ring relative flex h-8 flex-1 items-center rounded-full has-focus-visible:outline-2">
          <span aria-hidden className="absolute inset-x-0 h-1 rounded-full bg-white/25" />
          <motion.span
            aria-hidden
            style={{ clipPath: fill }}
            className="absolute inset-x-0 h-1 bg-white"
          />
          {length > 0 &&
            timings.map(({ at_ms: at, what }) => (
              <span
                key={`${at}-${what}`}
                aria-hidden
                style={{ left: `${Math.min(at / 1000 / length, 1) * 100}%` }}
                className="absolute h-2.5 w-0.5 -translate-x-1/2 rounded-full bg-white"
              />
            ))}
          <input
            ref={scrubber}
            type="range"
            min={0}
            max={length}
            step={0.001}
            defaultValue={0}
            aria-label="Position in the recording"
            onInput={({ currentTarget }) => {
              if (ref.current) {
                ref.current.pause();
                ref.current.currentTime = currentTarget.valueAsNumber;
              }
            }}
            className="absolute inset-0 w-full cursor-pointer opacity-0"
          />
        </div>
        <span
          ref={clock}
          className="w-14 text-right font-mono text-xs text-white/80 tabular-nums"
        />
      </div>
      <span
        aria-hidden
        className="shadow-rim pointer-events-none absolute inset-0 rounded-[inherit]"
      />
    </div>
  );
};
