import { useEffect, useRef } from "react";
import { cn } from "cn";
import { useInView, useReducedMotion } from "motion/react";

const play = async (video: HTMLVideoElement) => {
  try {
    await video.play();
  } catch {
    video.pause();
  }
};

/** A silent looping video that plays only while it is on screen, and not at all under reduced motion. */
export const LoopVideo = ({
  className,
  label,
  onAspect,
  paused = false,
  src,
}: {
  className?: string;
  label: string;
  /** Told the recording's width over its height, once that is known. */
  onAspect?: (aspect: number) => void;
  paused?: boolean;
  src: string;
}) => {
  const ref = useRef<HTMLVideoElement>(null);
  const seen = useInView(ref);
  const still = useReducedMotion() === true;
  const plays = seen && !paused && !still;

  useEffect(() => {
    const video = ref.current;

    if (plays && video) {
      void play(video);
    } else {
      video?.pause();
    }
  }, [plays]);

  return (
    <video
      ref={ref}
      src={src}
      aria-label={label}
      loop
      muted
      playsInline
      preload="metadata"
      onLoadedMetadata={({ currentTarget: { videoHeight, videoWidth } }) => {
        if (videoHeight > 0) {
          onAspect?.(videoWidth / videoHeight);
        }
      }}
      className={cn("object-cover", className)}
    />
  );
};
