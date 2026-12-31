import { useEffect, useRef } from "react";
import { cn } from "cn";
import { useInView, useReducedMotion } from "motion/react";

const play = async (video: HTMLVideoElement) => {
  try {
    await video.play();
  } catch {
    video.controls = true;
  }
};

/** A silent looping video that plays only while it is on screen, and not at all under reduced motion. */
export const LoopVideo = ({
  className,
  label,
  src,
}: {
  className?: string;
  label: string;
  src: string;
}) => {
  const ref = useRef<HTMLVideoElement>(null);
  const seen = useInView(ref);
  const still = useReducedMotion() === true;

  useEffect(() => {
    const video = ref.current;

    if (!video || still) {
      return;
    }

    if (seen) {
      void play(video);
    } else {
      video.pause();
    }
  }, [seen, still]);

  return (
    <video
      ref={ref}
      src={src}
      aria-label={label}
      controls={still}
      loop
      muted
      playsInline
      preload="metadata"
      className={cn("rounded-xl bg-black object-cover", className)}
    />
  );
};
